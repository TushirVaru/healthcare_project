import { sql } from 'drizzle-orm';
import {
  type AnyPgColumn,
  boolean,
  check,
  customType,
  index,
  pgTable,
  smallint,
  text,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { accessLevels } from './access-levels.js';

export const citext = customType<{ data: string; driverData: string }>({
  dataType() {
    return 'citext';
  },
});

export const users = pgTable(
  'users',
  {
    id: uuid('id').primaryKey(),
    accessLevel: smallint('access_level')
      .notNull()
      .references(() => accessLevels.level),
    fullName: varchar('full_name', { length: 150 }).notNull(),
    username: varchar('username', { length: 64 }).unique(),
    phone: varchar('phone', { length: 20 }).notNull().unique(),
    email: citext('email').unique(),
    passwordHash: text('password_hash').notNull(),
    mustChangePassword: boolean('must_change_password').notNull().default(true),
    isActive: boolean('is_active').notNull().default(true),
    managerId: uuid('manager_id').references((): AnyPgColumn => users.id),
    createdBy: uuid('created_by').references((): AnyPgColumn => users.id),
    failedLoginCount: smallint('failed_login_count').notNull().default(0),
    lockedUntil: timestamp('locked_until', { withTimezone: true }),
    lastLoginAt: timestamp('last_login_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('users_access_level_idx')
      .on(t.accessLevel)
      .where(sql`is_active`),
    index('users_manager_idx').on(t.managerId),
    check('users_phone_e164', sql`${t.phone} ~ '^\\+[1-9][0-9]{6,14}$'`),
  ],
);

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
