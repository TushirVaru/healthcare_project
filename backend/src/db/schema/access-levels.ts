import { sql } from 'drizzle-orm';
import { check, pgTable, smallint, timestamp, varchar } from 'drizzle-orm/pg-core';

export const accessLevels = pgTable(
  'access_levels',
  {
    level: smallint('level').primaryKey(),
    title: varchar('title', { length: 50 }).notNull().unique(),
    description: varchar('description', { length: 255 }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [check('access_levels_level_check', sql`${t.level} > 0`)],
);

export type AccessLevelRow = typeof accessLevels.$inferSelect;
export type NewAccessLevelRow = typeof accessLevels.$inferInsert;
