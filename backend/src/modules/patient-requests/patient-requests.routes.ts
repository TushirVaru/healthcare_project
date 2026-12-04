import { e164PhoneSchema } from '@healthcare/contracts';
import { desc, eq } from 'drizzle-orm';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { v7 as uuidv7 } from 'uuid';
import { z } from 'zod';
import { patientRequests, patients, users } from '../../db/schema/index.js';
import { AccessLevel } from '../../shared/constants/access-levels.js';
import { conflict, notFound, validation } from '../../shared/errors.js';
import { ok } from '../../shared/http/envelope.js';

const createPatientRequestBodySchema = z.object({
  fullName: z.string().trim().min(1).max(150),
  ageYears: z.coerce.number().int().min(0).max(130),
  sex: z.coerce.number().int().min(0).max(9),
  phone: z
    .string()
    .trim()
    .transform((val) => {
      if (!val) return null;
      if (!val.startsWith('+')) {
        const digits = val.replace(/\D/g, '');
        return digits.length === 10 ? `+91${digits}` : `+${digits}`;
      }
      return val;
    })
    .pipe(e164PhoneSchema.nullable())
    .optional(),
  addressLine: z.string().trim().min(1).max(255),
  locality: z.string().trim().min(1).max(100),
  city: z.string().trim().min(1).max(100),
  postalCode: z.string().trim().min(1).max(12),
});

const requestParamsSchema = z.object({
  requestId: z.string().uuid(),
});

export const patientRequestsRoutes: FastifyPluginAsyncZod = async (app) => {
  const adminOnly = app.requireAccessLevel(AccessLevel.ADMINISTRATOR);

  app.post(
    '/me/patient-requests',
    {
      preHandler: [app.authenticate],
      schema: {
        tags: ['Patients'],
        summary: 'Submit a new patient for admin approval (Health Worker)',
        security: [{ bearerAuth: [] }],
        body: createPatientRequestBodySchema,
      },
    },
    async (request, reply) => {
      const id = uuidv7();
      const [created] = await app.db
        .insert(patientRequests)
        .values({
          id,
          requestedByWorkerId: request.user.id,
          fullName: request.body.fullName,
          ageYears: request.body.ageYears,
          sex: request.body.sex,
          phone: request.body.phone || null,
          addressLine: request.body.addressLine,
          locality: request.body.locality,
          city: request.body.city,
          postalCode: request.body.postalCode,
          status: 'pending',
        })
        .returning();

      return reply.status(201).send(ok(created));
    },
  );

  app.get(
    '/me/patient-requests',
    {
      preHandler: [app.authenticate],
      schema: {
        tags: ['Patients'],
        summary: 'List patient requests submitted by current worker',
        security: [{ bearerAuth: [] }],
      },
    },
    async (request) => {
      const rows = await app.db
        .select()
        .from(patientRequests)
        .where(eq(patientRequests.requestedByWorkerId, request.user.id))
        .orderBy(desc(patientRequests.createdAt));

      return ok(rows);
    },
  );

  app.get(
    '/admin/patient-requests',
    {
      preHandler: [adminOnly],
      schema: {
        tags: ['Patients'],
        summary: 'List worker-submitted patient requests (Admin)',
        security: [{ bearerAuth: [] }],
      },
    },
    async () => {
      const rows = await app.db
        .select({
          id: patientRequests.id,
          requestedByWorkerId: patientRequests.requestedByWorkerId,
          requestedByWorkerName: users.fullName,
          fullName: patientRequests.fullName,
          ageYears: patientRequests.ageYears,
          sex: patientRequests.sex,
          phone: patientRequests.phone,
          addressLine: patientRequests.addressLine,
          locality: patientRequests.locality,
          city: patientRequests.city,
          postalCode: patientRequests.postalCode,
          status: patientRequests.status,
          createdPatientId: patientRequests.createdPatientId,
          createdAt: patientRequests.createdAt,
        })
        .from(patientRequests)
        .leftJoin(users, eq(users.id, patientRequests.requestedByWorkerId))
        .orderBy(desc(patientRequests.createdAt));

      return ok(rows);
    },
  );

  app.post(
    '/admin/patient-requests/:requestId/approve',
    {
      preHandler: [adminOnly],
      schema: {
        tags: ['Patients'],
        summary: 'Approve a worker-submitted patient and add to database (Admin)',
        security: [{ bearerAuth: [] }],
        params: requestParamsSchema,
      },
    },
    async (request) => {
      const { requestId } = request.params;
      const result = await app.db.transaction(async (tx) => {
        const [reqRow] = await tx
          .select()
          .from(patientRequests)
          .where(eq(patientRequests.id, requestId))
          .limit(1);

        if (!reqRow) throw notFound('Patient request not found');
        if (reqRow.status !== 'pending') {
          throw conflict(`Patient request is already ${reqRow.status}`);
        }

        const newPatientId = uuidv7();
        let normalizedPhone = reqRow.phone?.trim() || null;
        if (normalizedPhone && !normalizedPhone.startsWith('+')) {
          const digits = normalizedPhone.replace(/\D/g, '');
          normalizedPhone = digits.length === 10 ? `+91${digits}` : `+${digits}`;
        }

        let createdPatient;
        try {
          [createdPatient] = await tx
            .insert(patients)
            .values({
              id: newPatientId,
              fullName: reqRow.fullName,
              ageYears: reqRow.ageYears,
              sex: reqRow.sex,
              phone: normalizedPhone,
              addressLine: reqRow.addressLine,
              locality: reqRow.locality,
              city: reqRow.city,
              postalCode: reqRow.postalCode,
              assignedWorkerId: reqRow.requestedByWorkerId,
            })
            .returning();
        } catch (err: unknown) {
          const pgCode =
            typeof err === 'object' && err !== null && 'code' in err
              ? String((err as { code?: unknown }).code)
              : '';
          if (pgCode === '23505') {
            throw conflict('A patient with this phone number already exists.');
          }
          if (pgCode === '23514') {
            throw validation('Patient details failed database validation.', [
              { path: 'phone', message: 'Phone must be in E.164 format (e.g. +919876543210)' },
            ]);
          }
          throw err;
        }

        const [updatedReq] = await tx
          .update(patientRequests)
          .set({
            status: 'approved',
            reviewedByAdminId: request.user.id,
            reviewedAt: new Date(),
            createdPatientId: newPatientId,
          })
          .where(eq(patientRequests.id, requestId))
          .returning();

        return { request: updatedReq, patient: createdPatient };
      });

      return ok(result);
    },
  );

  app.post(
    '/admin/patient-requests/:requestId/reject',
    {
      preHandler: [adminOnly],
      schema: {
        tags: ['Patients'],
        summary: 'Reject a worker-submitted patient request (Admin)',
        security: [{ bearerAuth: [] }],
        params: requestParamsSchema,
      },
    },
    async (request) => {
      const { requestId } = request.params;
      const [reqRow] = await app.db
        .select()
        .from(patientRequests)
        .where(eq(patientRequests.id, requestId))
        .limit(1);

      if (!reqRow) throw notFound('Patient request not found');
      if (reqRow.status !== 'pending') {
        throw conflict(`Patient request is already ${reqRow.status}`);
      }

      const [updated] = await app.db
        .update(patientRequests)
        .set({
          status: 'rejected',
          reviewedByAdminId: request.user.id,
          reviewedAt: new Date(),
        })
        .where(eq(patientRequests.id, requestId))
        .returning();

      return ok(updated);
    },
  );
};
