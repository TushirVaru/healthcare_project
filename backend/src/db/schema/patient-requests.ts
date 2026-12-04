import { integer, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { users } from './users.js';

export const patientRequests = pgTable('patient_requests', {
  id: uuid('id').primaryKey(),
  requestedByWorkerId: uuid('requested_by_worker_id')
    .notNull()
    .references(() => users.id),
  fullName: text('full_name').notNull(),
  ageYears: integer('age_years').notNull(),
  sex: integer('sex').notNull().default(0),
  phone: text('phone'),
  addressLine: text('address_line').notNull(),
  locality: text('locality').notNull(),
  city: text('city').notNull(),
  postalCode: text('postal_code').notNull(),
  status: text('status').notNull().default('pending'), // 'pending' | 'approved' | 'rejected'
  reviewedByAdminId: uuid('reviewed_by_admin_id').references(() => users.id),
  reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
  createdPatientId: uuid('created_patient_id'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});
