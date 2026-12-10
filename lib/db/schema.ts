import { jsonb, pgTable, text, timestamp } from 'drizzle-orm/pg-core'

export const missionSaves = pgTable('mission_saves', {
  userId: text('userId').primaryKey(),
  payload: jsonb('payload').notNull().$type<Record<string, unknown>>(),
  updatedAt: timestamp('updatedAt', { withTimezone: true }).notNull().defaultNow(),
})
