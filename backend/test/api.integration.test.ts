import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import argon2 from 'argon2';
import type { FastifyInstance } from 'fastify';
import { Pool } from 'pg';
import { v7 as uuidv7 } from 'uuid';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.js';
import { createDb, type Database } from '../src/db/client.js';
import {
  accessLevels,
  auditEvents,
  patientLogs,
  patients,
  recordings,
  refreshTokens,
  users,
} from '../src/db/schema/index.js';
import { AccessLevel } from '../src/shared/constants/access-levels.js';
import { LocationStatus, PatientSex } from '../src/shared/constants/codes.js';
import { LocalStorageAdapter } from '../src/storage/local-storage.js';
import { TEST_ENV } from './helpers/build-test-app.js';

const testDbUrl = process.env.DATABASE_URL_TEST;
const describeIfTestDb = testDbUrl ? describe : describe.skip;

describeIfTestDb('End-to-end API integration against PostgreSQL', () => {
  let pool: Pool;
  let db: Database;
  let app: FastifyInstance;
  let storageDir: string;

  const adminId = uuidv7();
  const workerAId = uuidv7();
  const workerBId = uuidv7();
  const adminPhone = `+91970${String(Math.floor(1_000_000 + Math.random() * 8_999_999))}`;
  const workerAPhone = `+91971${String(Math.floor(1_000_000 + Math.random() * 8_999_999))}`;
  const workerBPhone = `+91972${String(Math.floor(1_000_000 + Math.random() * 8_999_999))}`;
  const initialPassword = 'TempPassword123!';

  const patient1Id = uuidv7();
  const patient2Id = uuidv7();
  const patient3Id = uuidv7();

  beforeAll(async () => {
    pool = new Pool({ connectionString: testDbUrl });
    db = createDb(pool);
    storageDir = await fs.mkdtemp(path.join(os.tmpdir(), 'hc-api-int-'));

    const env = { ...TEST_ENV, DATABASE_URL: testDbUrl!, STORAGE_DIR: storageDir };
    const storage = new LocalStorageAdapter({
      rootDir: storageDir,
      signingSecret: env.STORAGE_SIGNING_SECRET,
      publicApiBase: env.PUBLIC_API_BASE,
    });
    await storage.ensureRootDir();

    app = await buildApp({ env, db: { pool }, storage });

    // Clean leftover integration rows cleanly via truncation if isolated test DB
    await db.delete(recordings);
    await db.delete(patientLogs);
    await db.delete(patients);
    await db.delete(refreshTokens);
    await db.delete(auditEvents);
    await db.delete(users);

    await db
      .insert(accessLevels)
      .values([
        {
          level: AccessLevel.ADMINISTRATOR,
          title: 'Administrator',
          description: 'Manages health workers; views all reports',
        },
        {
          level: AccessLevel.HEALTH_WORKER,
          title: 'Health Worker',
          description: 'Logs patients, checkups and voice/video notes in the field',
        },
      ])
      .onConflictDoNothing();

    const hash = await argon2.hash(initialPassword, { type: argon2.argon2id });

    await db.insert(users).values([
      {
        id: adminId,
        accessLevel: AccessLevel.ADMINISTRATOR,
        fullName: 'Ravi Admin',
        phone: adminPhone,
        passwordHash: hash,
        mustChangePassword: false,
        isActive: true,
      },
      {
        id: workerAId,
        accessLevel: AccessLevel.HEALTH_WORKER,
        fullName: 'Asha Worker',
        phone: workerAPhone,
        passwordHash: hash,
        mustChangePassword: false,
        isActive: true,
      },
      {
        id: workerBId,
        accessLevel: AccessLevel.HEALTH_WORKER,
        fullName: 'Meera Worker',
        phone: workerBPhone,
        passwordHash: hash,
        mustChangePassword: false,
        isActive: true,
      },
    ]);

    await db.insert(patients).values([
      {
        id: patient1Id,
        fullName: 'Lakshmi Patient',
        ageYears: 54,
        sex: PatientSex.FEMALE,
        phone: `+91961${String(Math.floor(1_000_000 + Math.random() * 8_999_999))}`,
        addressLine: '10 4th Cross',
        locality: 'Koramangala',
        city: 'Bengaluru',
        postalCode: '560034',
        assignedWorkerId: workerAId,
      },
      {
        id: patient2Id,
        fullName: 'Ramesh Unassigned',
        ageYears: 42,
        sex: PatientSex.MALE,
        phone: `+91962${String(Math.floor(1_000_000 + Math.random() * 8_999_999))}`,
        addressLine: '20 1st Main',
        locality: 'Koramangala',
        city: 'Bengaluru',
        postalCode: '560034',
        assignedWorkerId: null,
      },
      {
        id: patient3Id,
        fullName: 'Sita Indiranagar',
        ageYears: 62,
        sex: PatientSex.FEMALE,
        phone: `+91963${String(Math.floor(1_000_000 + Math.random() * 8_999_999))}`,
        addressLine: '30 100ft Rd',
        locality: 'Indiranagar',
        city: 'Bengaluru',
        postalCode: '560038',
        assignedWorkerId: null,
      },
    ]);
  });

  afterAll(async () => {
    await db.delete(recordings);
    await db.delete(patientLogs);
    await db.delete(patients);
    await db.delete(refreshTokens);
    await db.delete(auditEvents);
    await db.delete(users);
    await app.close();
    await fs.rm(storageDir, { recursive: true, force: true });
  });

  it('supports login, refresh rotation, reuse revocation, and 5-attempt lockout', async () => {
    const loginRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { phone: adminPhone, password: initialPassword },
    });
    expect(loginRes.statusCode).toBe(200);
    const session1 = loginRes.json().data;
    expect(session1.accessToken).toBeDefined();
    expect(session1.refreshToken).toBeDefined();
    expect(session1.user.id).toBe(adminId);

    const refreshRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/refresh',
      payload: { refreshToken: session1.refreshToken },
    });
    expect(refreshRes.statusCode).toBe(200);
    const session2 = refreshRes.json().data;
    expect(session2.refreshToken).not.toBe(session1.refreshToken);

    // Replaying old refresh token triggers AUTH_TOKEN_REUSED and revokes family
    const reuseRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/refresh',
      payload: { refreshToken: session1.refreshToken },
    });
    expect(reuseRes.statusCode).toBe(401);
    expect(reuseRes.json().error.code).toBe('AUTH_TOKEN_REUSED');

    const followUpRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/refresh',
      payload: { refreshToken: session2.refreshToken },
    });
    expect(followUpRes.statusCode).toBe(401);

    // Create a throwaway worker and trigger 5x bad password lockout
    const adminToken = session2.accessToken;
    const lockedPhone = `+91973${String(Math.floor(1_000_000 + Math.random() * 8_999_999))}`;
    const createRes = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/workers',
      headers: { authorization: `Bearer ${adminToken}` },
      payload: {
        fullName: 'Lockout Victim',
        phone: lockedPhone,
        temporaryPassword: 'TempPass999!',
      },
    });
    expect(createRes.statusCode).toBe(201);

    for (let i = 0; i < 4; i++) {
      const bad = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/login',
        remoteAddress: '10.0.0.20',
        payload: { phone: lockedPhone, password: 'wrong-password' },
      });
      expect(bad.statusCode).toBe(401);
      expect(bad.json().error.code).toBe('AUTH_INVALID_CREDENTIALS');
    }

    const lockAttempt = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      remoteAddress: '10.0.0.20',
      payload: { phone: lockedPhone, password: 'wrong-password' },
    });
    expect(lockAttempt.statusCode).toBe(423);
    expect(lockAttempt.json().error.code).toBe('AUTH_ACCOUNT_LOCKED');
  });

  it('enforces mustChangePassword gate and worker deactivation', async () => {
    const adminLogin = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { phone: adminPhone, password: initialPassword },
    });
    const adminToken = adminLogin.json().data.accessToken;

    const newWorkerPhone = `+91974${String(Math.floor(1_000_000 + Math.random() * 8_999_999))}`;
    const createRes = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/workers',
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { fullName: 'Temp Worker', phone: newWorkerPhone },
    });
    expect(createRes.statusCode).toBe(201);
    const { worker, temporaryPassword } = createRes.json().data;
    expect(worker.mustChangePassword).toBe(true);

    const wLogin = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      remoteAddress: '10.0.0.30',
      payload: { phone: newWorkerPhone, password: temporaryPassword },
    });
    expect(wLogin.statusCode).toBe(200);
    const wToken = wLogin.json().data.accessToken;

    const blockedRes = await app.inject({
      method: 'GET',
      url: '/api/v1/me/patients',
      headers: { authorization: `Bearer ${wToken}` },
    });
    expect(blockedRes.statusCode).toBe(403);
    expect(blockedRes.json().error.code).toBe('AUTH_PASSWORD_CHANGE_REQUIRED');

    const meRes = await app.inject({
      method: 'GET',
      url: '/api/v1/auth/me',
      headers: { authorization: `Bearer ${wToken}` },
    });
    expect(meRes.statusCode).toBe(200);

    const changeRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/change-password',
      headers: { authorization: `Bearer ${wToken}` },
      payload: { currentPassword: temporaryPassword, newPassword: 'BrandNewPassword123!' },
    });
    expect(changeRes.statusCode).toBe(200);
    expect(changeRes.json().data.mustChangePassword).toBe(false);

    const allowedRes = await app.inject({
      method: 'GET',
      url: '/api/v1/me/patients',
      headers: { authorization: `Bearer ${wToken}` },
    });
    expect(allowedRes.statusCode).toBe(200);

    // Admin deactivates worker -> immediately rejected
    const deactRes = await app.inject({
      method: 'PATCH',
      url: `/api/v1/admin/workers/${worker.id}/status`,
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { status: 'inactive' },
    });
    expect(deactRes.statusCode).toBe(200);
    expect(deactRes.json().data.isActive).toBe(false);

    const afterDeact = await app.inject({
      method: 'GET',
      url: '/api/v1/me/patients',
      headers: { authorization: `Bearer ${wToken}` },
    });
    expect(afterDeact.statusCode).toBe(401);
  });

  it('handles assignments, patient ownership, idempotent logs, recordings, maps, and reports', async () => {
    const adminLogin = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      remoteAddress: '10.0.0.40',
      payload: { phone: adminPhone, password: initialPassword },
    });
    const adminToken = adminLogin.json().data.accessToken;

    const workerALogin = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      remoteAddress: '10.0.0.41',
      payload: { phone: workerAPhone, password: initialPassword },
    });
    const workerAToken = workerALogin.json().data.accessToken;

    const workerBLogin = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      remoteAddress: '10.0.0.42',
      payload: { phone: workerBPhone, password: initialPassword },
    });
    const workerBToken = workerBLogin.json().data.accessToken;

    // Atomic assignment failure leaves patient2 unassigned
    const badAssign = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/assignments',
      headers: { authorization: `Bearer ${adminToken}` },
      payload: {
        patientIds: [patient2Id, '01950000-0000-7000-8100-999999999999'],
        healthWorkerId: workerBId,
      },
    });
    expect(badAssign.statusCode).toBe(404);

    // Admin filter check
    const filterRes = await app.inject({
      method: 'GET',
      url: '/api/v1/admin/patients?locality=Koramangala&assigned=unassigned',
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(filterRes.statusCode).toBe(200);
    expect(filterRes.json().data.map((p: { id: string }) => p.id)).toEqual([patient2Id]);

    // Assign patient2 & patient3 to workerB
    const assignRes = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/assignments',
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { patientIds: [patient2Id, patient3Id], healthWorkerId: workerBId },
    });
    expect(assignRes.statusCode).toBe(200);
    expect(assignRes.json().data.updatedCount).toBe(2);

    // WorkerA cannot access patient2 (owned by workerB) -> 403 PATIENT_NOT_ASSIGNED
    const deniedPatient = await app.inject({
      method: 'GET',
      url: `/api/v1/patients/${patient2Id}`,
      headers: { authorization: `Bearer ${workerAToken}` },
    });
    expect(deniedPatient.statusCode).toBe(403);
    expect(deniedPatient.json().error.code).toBe('PATIENT_NOT_ASSIGNED');

    // Invalid BP pair -> 400 VALIDATION_ERROR
    const logId = uuidv7();
    const badBp = await app.inject({
      method: 'POST',
      url: '/api/v1/patient-logs',
      headers: { authorization: `Bearer ${workerAToken}` },
      payload: {
        id: logId,
        patientId: patient1Id,
        clientCreatedAt: '2026-12-03T08:00:00Z',
        bpSystolicMmHg: 80,
        bpDiastolicMmHg: 110,
        location: {
          latitude: 12.9352,
          longitude: 77.6245,
          accuracyM: 10,
          capturedAt: '2026-12-03T08:00:00Z',
          status: LocationStatus.OK,
          isMocked: false,
        },
      },
    });
    expect(badBp.statusCode).toBe(400);
    expect(badBp.json().error.code).toBe('VALIDATION_ERROR');

    // Create log (201), replay idempotently (200)
    const logPayload = {
      id: logId,
      patientId: patient1Id,
      clientCreatedAt: '2026-12-03T08:00:00Z',
      notes: 'Mild fever, advised rest',
      spo2Percent: 97,
      bpSystolicMmHg: 124,
      bpDiastolicMmHg: 82,
      heartRateBpm: 78,
      bloodGlucoseMmolL: 5.8,
      isUrgent: true,
      followUpRequired: true,
      followUpDate: '2026-12-10',
      location: {
        latitude: 12.9352,
        longitude: 77.6245,
        accuracyM: 9.2,
        capturedAt: '2026-12-03T08:00:00Z',
        status: LocationStatus.OK,
        isMocked: false,
      },
    };
    const createLog1 = await app.inject({
      method: 'POST',
      url: '/api/v1/patient-logs',
      headers: { authorization: `Bearer ${workerAToken}` },
      payload: logPayload,
    });
    expect(createLog1.statusCode).toBe(201);

    const createLog2 = await app.inject({
      method: 'POST',
      url: '/api/v1/patient-logs',
      headers: { authorization: `Bearer ${workerAToken}` },
      payload: logPayload,
    });
    expect(createLog2.statusCode).toBe(200);
    expect(createLog2.json().data.id).toBe(logId);

    // Recordings: duration/size validation
    const voiceBytes = Buffer.from('fake-m4a-audio-bytes-for-test');
    const voiceSha = crypto.createHash('sha256').update(voiceBytes).digest('hex');

    const tooLong = await app.inject({
      method: 'POST',
      url: '/api/v1/recordings/upload-url',
      headers: { authorization: `Bearer ${workerAToken}` },
      payload: {
        logId,
        kind: 'video',
        sizeBytes: 1024,
        sha256: voiceSha,
        durationMs: 25000,
        mimeType: 'video/mp4',
      },
    });
    expect(tooLong.statusCode).toBe(422);
    expect(tooLong.json().error.code).toBe('RECORDING_TOO_LONG');

    const tooLarge = await app.inject({
      method: 'POST',
      url: '/api/v1/recordings/upload-url',
      headers: { authorization: `Bearer ${workerAToken}` },
      payload: {
        logId,
        kind: 'video',
        sizeBytes: 60_000_000,
        sha256: voiceSha,
        durationMs: 10000,
        mimeType: 'video/mp4',
      },
    });
    expect(tooLarge.statusCode).toBe(413);
    expect(tooLarge.json().error.code).toBe('RECORDING_TOO_LARGE');

    // Happy-path voice upload + complete + playback
    const upUrlRes = await app.inject({
      method: 'POST',
      url: '/api/v1/recordings/upload-url',
      headers: { authorization: `Bearer ${workerAToken}` },
      payload: {
        logId,
        kind: 'voice',
        sizeBytes: voiceBytes.byteLength,
        sha256: voiceSha,
        durationMs: 12000,
        mimeType: 'audio/mp4',
      },
    });
    expect(upUrlRes.statusCode).toBe(201);
    const { recordingId, uploadUrl } = upUrlRes.json().data;
    const uploadPath = new URL(uploadUrl).pathname;

    const putRes = await app.inject({
      method: 'PUT',
      url: uploadPath,
      headers: { 'content-type': 'audio/mp4' },
      payload: voiceBytes,
    });
    expect(putRes.statusCode).toBe(204);

    const completeRes = await app.inject({
      method: 'POST',
      url: `/api/v1/recordings/${recordingId}/complete`,
      headers: { authorization: `Bearer ${workerAToken}` },
    });
    expect(completeRes.statusCode).toBe(200);
    expect(completeRes.json().data.uploadStatus).toBe(1);

    // Duplicate voice on same log -> 409 RECORDING_ALREADY_EXISTS
    const dupVoice = await app.inject({
      method: 'POST',
      url: '/api/v1/recordings/upload-url',
      headers: { authorization: `Bearer ${workerAToken}` },
      payload: {
        logId,
        kind: 'voice',
        sizeBytes: voiceBytes.byteLength,
        sha256: voiceSha,
        durationMs: 5000,
        mimeType: 'audio/mp4',
      },
    });
    expect(dupVoice.statusCode).toBe(409);
    expect(dupVoice.json().error.code).toBe('RECORDING_ALREADY_EXISTS');

    // Playback URL issued & streams audio bytes
    const playRes = await app.inject({
      method: 'GET',
      url: `/api/v1/recordings/${recordingId}/playback-url`,
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(playRes.statusCode).toBe(200);
    const downloadPath = new URL(playRes.json().data.playbackUrl).pathname;

    const dlRes = await app.inject({ method: 'GET', url: downloadPath });
    expect(dlRes.statusCode).toBe(200);
    expect(dlRes.rawPayload).toEqual(voiceBytes);

    // Video SHA mismatch -> 422 RECORDING_VERIFICATION_FAILED
    const vidUpRes = await app.inject({
      method: 'POST',
      url: '/api/v1/recordings/upload-url',
      headers: { authorization: `Bearer ${workerAToken}` },
      payload: {
        logId,
        kind: 'video',
        sizeBytes: voiceBytes.byteLength,
        sha256: 'c'.repeat(64),
        durationMs: 10000,
        mimeType: 'video/mp4',
      },
    });
    expect(vidUpRes.statusCode).toBe(201);
    const { recordingId: vidId, uploadUrl: vidUploadUrl } = vidUpRes.json().data;
    await app.inject({
      method: 'PUT',
      url: new URL(vidUploadUrl).pathname,
      headers: { 'content-type': 'video/mp4' },
      payload: voiceBytes,
    });
    const vidComplete = await app.inject({
      method: 'POST',
      url: `/api/v1/recordings/${vidId}/complete`,
      headers: { authorization: `Bearer ${workerAToken}` },
    });
    expect(vidComplete.statusCode).toBe(422);
    expect(vidComplete.json().error.code).toBe('RECORDING_VERIFICATION_FAILED');

    // WorkerB denied playback of WorkerA's recording
    const playDenied = await app.inject({
      method: 'GET',
      url: `/api/v1/recordings/${recordingId}/playback-url`,
      headers: { authorization: `Bearer ${workerBToken}` },
    });
    expect(playDenied.statusCode).toBe(403);
    expect(playDenied.json().error.code).toBe('PATIENT_NOT_ASSIGNED');

    // Map & Reports endpoints
    const myMap = await app.inject({
      method: 'GET',
      url: '/api/v1/me/map/logs',
      headers: { authorization: `Bearer ${workerAToken}` },
    });
    expect(myMap.statusCode).toBe(200);
    expect(myMap.json().data.features.length).toBe(1);

    const adminStats = await app.inject({
      method: 'GET',
      url: '/api/v1/admin/reports/summary',
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(adminStats.statusCode).toBe(200);
    expect(adminStats.json().data.totalLogs).toBe(1);
    expect(adminStats.json().data.voiceCoveragePct).toBe(100);

    const leaderboard = await app.inject({
      method: 'GET',
      url: '/api/v1/admin/reports/workers',
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(leaderboard.statusCode).toBe(200);
    expect(leaderboard.json().data.length).toBeGreaterThanOrEqual(2);

    const pReport = await app.inject({
      method: 'GET',
      url: `/api/v1/admin/reports/patients/${patient1Id}`,
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(pReport.statusCode).toBe(200);
    expect(pReport.json().data.logs.length).toBe(1);

    // Unassign patient3
    const unassignRes = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/assignments/unassign',
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { patientIds: [patient3Id] },
    });
    expect(unassignRes.statusCode).toBe(200);
    expect(unassignRes.json().data.patients[0].assignedWorkerId).toBeNull();
  });
});
