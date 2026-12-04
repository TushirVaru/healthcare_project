import { z } from 'zod';
import { LocationStatus } from '../codes.js';
import { DEFAULT_PAGE, DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE } from '../limits.js';

export const uuidSchema = z.string().uuid();

export const e164PhoneSchema = z
  .string()
  .trim()
  .regex(/^\+[1-9][0-9]{6,14}$/, 'Phone must be in E.164 format, e.g. +919876543210');

export const isoDatetimeSchema = z.string().datetime({ offset: true });

export const dateYyyyMmDdSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format');

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(DEFAULT_PAGE),
  pageSize: z.coerce.number().int().min(1).max(MAX_PAGE_SIZE).default(DEFAULT_PAGE_SIZE),
});

export const pageMetaSchema = z.object({
  page: z.number().int().min(1),
  pageSize: z.number().int().min(1),
  total: z.number().int().min(0),
});

export type PageMeta = z.infer<typeof pageMetaSchema>;

export function envelopeSchema<T extends z.ZodTypeAny>(dataSchema: T) {
  return z.object({
    data: dataSchema,
  });
}

export function listEnvelopeSchema<T extends z.ZodTypeAny>(itemSchema: T) {
  return z.object({
    data: z.array(itemSchema),
    meta: pageMetaSchema,
  });
}

export const errorDetailSchema = z.object({
  path: z.string(),
  message: z.string(),
});

export const errorEnvelopeSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    details: z.array(errorDetailSchema),
    requestId: z.string(),
  }),
});

export const locationInputSchema = z
  .object({
    latitude: z.number().min(-90).max(90).nullable(),
    longitude: z.number().min(-180).max(180).nullable(),
    accuracyM: z.number().min(0).nullable(),
    capturedAt: isoDatetimeSchema.nullable(),
    status: z.union([
      z.literal(LocationStatus.OK),
      z.literal(LocationStatus.LOW_ACCURACY),
      z.literal(LocationStatus.NO_FIX),
      z.literal(LocationStatus.PERMISSION_DENIED),
    ]),
    isMocked: z.boolean().default(false),
    address: z.string().trim().max(500).nullable().optional(),
  })
  .superRefine((loc, ctx) => {
    const latNull = loc.latitude === null;
    const lonNull = loc.longitude === null;
    if (latNull !== lonNull) {
      ctx.addIssue({
        code: 'custom',
        message: 'Latitude and longitude must both be provided or both be null',
        path: ['latitude'],
      });
    }
    const expectsNull =
      loc.status === LocationStatus.NO_FIX || loc.status === LocationStatus.PERMISSION_DENIED;
    if (latNull !== expectsNull) {
      ctx.addIssue({
        code: 'custom',
        message: 'Coordinates must be null iff location status is no fix (2) or permission denied (3)',
        path: ['status'],
      });
    }
  });

export type LocationInput = z.infer<typeof locationInputSchema>;
