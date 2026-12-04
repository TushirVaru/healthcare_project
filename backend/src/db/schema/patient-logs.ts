import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  date,
  doublePrecision,
  index,
  numeric,
  pgTable,
  real,
  smallint,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import {
  BLOOD_GLUCOSE_MAX,
  BLOOD_GLUCOSE_MIN,
  BP_DIASTOLIC_MAX,
  BP_DIASTOLIC_MIN,
  BP_SYSTOLIC_MAX,
  BP_SYSTOLIC_MIN,
  HEART_RATE_MAX,
  HEART_RATE_MIN,
  LocationStatus,
  SPO2_MAX,
  SPO2_MIN,
} from '@healthcare/contracts';
import { patients } from './patients.js';
import { users } from './users.js';

const LOCATION_STATUS_LIST = [
  LocationStatus.OK,
  LocationStatus.LOW_ACCURACY,
  LocationStatus.NO_FIX,
  LocationStatus.PERMISSION_DENIED,
].join(',');

const NO_COORDS_STATUS_LIST = [LocationStatus.NO_FIX, LocationStatus.PERMISSION_DENIED].join(',');

export const patientLogs = pgTable(
  'patient_logs',
  {
    id: uuid('id').primaryKey(),
    patientId: uuid('patient_id')
      .notNull()
      .references(() => patients.id),
    healthWorkerId: uuid('health_worker_id')
      .notNull()
      .references(() => users.id),
    notes: varchar('notes', { length: 1000 }),
    spo2Percent: smallint('spo2_percent'),
    bpSystolicMmHg: smallint('bp_systolic_mmhg'),
    bpDiastolicMmHg: smallint('bp_diastolic_mmhg'),
    heartRateBpm: smallint('heart_rate_bpm'),
    bloodGlucoseMmolL: numeric('blood_glucose_mmol_l', {
      precision: 4,
      scale: 1,
      mode: 'number',
    }),
    isUrgent: boolean('is_urgent').notNull().default(false),
    followUpRequired: boolean('follow_up_required').notNull().default(false),
    followUpDate: date('follow_up_date'),
    latitude: doublePrecision('latitude'),
    longitude: doublePrecision('longitude'),
    locationAccuracyM: real('location_accuracy_m'),
    locationCapturedAt: timestamp('location_captured_at', { withTimezone: true }),
    locationStatus: smallint('location_status').notNull().default(LocationStatus.OK),
    locationIsMocked: boolean('location_is_mocked').notNull().default(false),
    locationAddress: varchar('location_address', { length: 500 }),
    appVersion: varchar('app_version', { length: 20 }),
    clientCreatedAt: timestamp('client_created_at', { withTimezone: true }).notNull(),
    receivedAt: timestamp('received_at', { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('patient_logs_patient_created_idx').on(t.patientId, t.clientCreatedAt.desc()),
    index('patient_logs_worker_created_idx').on(t.healthWorkerId, t.clientCreatedAt.desc()),
    index('patient_logs_created_idx').on(t.clientCreatedAt.desc()),
    index('patient_logs_location_idx')
      .on(t.latitude, t.longitude)
      .where(sql`latitude IS NOT NULL`),
    index('patient_logs_follow_up_idx')
      .on(t.followUpDate)
      .where(sql`follow_up_required`),
    index('patient_logs_urgent_idx')
      .on(t.clientCreatedAt.desc())
      .where(sql`is_urgent`),
    check(
      'patient_logs_spo2_percent_check',
      sql`${t.spo2Percent} BETWEEN ${sql.raw(String(SPO2_MIN))} AND ${sql.raw(String(SPO2_MAX))}`,
    ),
    check(
      'patient_logs_bp_systolic_mmhg_check',
      sql`${t.bpSystolicMmHg} BETWEEN ${sql.raw(String(BP_SYSTOLIC_MIN))} AND ${sql.raw(String(BP_SYSTOLIC_MAX))}`,
    ),
    check(
      'patient_logs_bp_diastolic_mmhg_check',
      sql`${t.bpDiastolicMmHg} BETWEEN ${sql.raw(String(BP_DIASTOLIC_MIN))} AND ${sql.raw(String(BP_DIASTOLIC_MAX))}`,
    ),
    check(
      'patient_logs_heart_rate_bpm_check',
      sql`${t.heartRateBpm} BETWEEN ${sql.raw(String(HEART_RATE_MIN))} AND ${sql.raw(String(HEART_RATE_MAX))}`,
    ),
    check(
      'patient_logs_blood_glucose_mmol_l_check',
      sql`${t.bloodGlucoseMmolL} BETWEEN ${sql.raw(String(BLOOD_GLUCOSE_MIN))} AND ${sql.raw(String(BLOOD_GLUCOSE_MAX))}`,
    ),
    check(
      'patient_logs_bp_pair',
      sql`(${t.bpSystolicMmHg} IS NULL) = (${t.bpDiastolicMmHg} IS NULL) AND (${t.bpSystolicMmHg} IS NULL OR ${t.bpDiastolicMmHg} < ${t.bpSystolicMmHg})`,
    ),
    check('patient_logs_latitude_check', sql`${t.latitude} BETWEEN -90 AND 90`),
    check('patient_logs_longitude_check', sql`${t.longitude} BETWEEN -180 AND 180`),
    check('patient_logs_location_accuracy_m_check', sql`${t.locationAccuracyM} >= 0`),
    check(
      'patient_logs_location_status_check',
      sql`${t.locationStatus} IN (${sql.raw(LOCATION_STATUS_LIST)})`,
    ),
    check(
      'patient_logs_follow_up_consistent',
      sql`${t.followUpRequired} = (${t.followUpDate} IS NOT NULL)`,
    ),
    check(
      'patient_logs_location_consistent',
      sql`(${t.latitude} IS NULL) = (${t.longitude} IS NULL) AND (${t.latitude} IS NULL) = (${t.locationStatus} IN (${sql.raw(NO_COORDS_STATUS_LIST)}))`,
    ),
  ],
);

export type PatientLog = typeof patientLogs.$inferSelect;
export type NewPatientLog = typeof patientLogs.$inferInsert;
