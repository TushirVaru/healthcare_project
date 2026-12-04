import { sql } from 'drizzle-orm';
import { check, index, pgTable, smallint, timestamp, uuid, varchar } from 'drizzle-orm/pg-core';
import { AGE_MAX_YEARS, AGE_MIN_YEARS, PatientSex } from '@healthcare/contracts';
import { users } from './users.js';

const SEX_LIST = [
  PatientSex.NOT_KNOWN,
  PatientSex.MALE,
  PatientSex.FEMALE,
  PatientSex.NOT_APPLICABLE,
].join(',');

export const patients = pgTable(
  'patients',
  {
    id: uuid('id').primaryKey(),
    fullName: varchar('full_name', { length: 150 }).notNull(),
    ageYears: smallint('age_years').notNull(),
    sex: smallint('sex').notNull(),
    phone: varchar('phone', { length: 20 }).unique(),
    addressLine: varchar('address_line', { length: 255 }).notNull(),
    locality: varchar('locality', { length: 100 }).notNull(),
    city: varchar('city', { length: 100 }).notNull(),
    postalCode: varchar('postal_code', { length: 12 }).notNull(),
    assignedWorkerId: uuid('assigned_worker_id').references(() => users.id),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('patients_assigned_worker_idx')
      .on(t.assignedWorkerId)
      .where(sql`assigned_worker_id IS NOT NULL`),
    index('patients_location_text_idx').on(t.city, t.locality, t.postalCode),
    index('patients_sex_idx').on(t.sex),
    index('patients_name_trgm_idx').using('gin', t.fullName.op('gin_trgm_ops')),
    check(
      'patients_age_years_check',
      sql`${t.ageYears} BETWEEN ${sql.raw(String(AGE_MIN_YEARS))} AND ${sql.raw(String(AGE_MAX_YEARS))}`,
    ),
    check('patients_sex_check', sql`${t.sex} IN (${sql.raw(SEX_LIST)})`),
    check('patients_phone_e164', sql`${t.phone} ~ '^\\+[1-9][0-9]{6,14}$'`),
  ],
);

export type PatientRow = typeof patients.$inferSelect;
export type NewPatientRow = typeof patients.$inferInsert;
