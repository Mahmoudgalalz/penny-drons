import { sqliteTable, text, integer, real } from 'drizzle-orm/sqlite-core';
import { sql, relations } from 'drizzle-orm';
import { users } from './users.schema';

export const drones = sqliteTable('drones', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  userId: integer('user_id')
    .notNull()
    .references(() => users.id),
  latitude: real('latitude').notNull(),
  longitude: real('longitude').notNull(),
  status: text('status', {
    enum: ['idle', 'assigned', 'delivering', 'broken'],
  })
    .notNull()
    .default('idle'),
  currentOrderId: integer('current_order_id'),
  lastHeartbeat: integer('last_heartbeat', { mode: 'timestamp' })
    .notNull()
    .default(sql`(unixepoch())`),
  createdAt: integer('created_at', { mode: 'timestamp' })
    .notNull()
    .default(sql`(unixepoch())`),
  updatedAt: integer('updated_at', { mode: 'timestamp' })
    .notNull()
    .default(sql`(unixepoch())`),
});

export const dronesRelations = relations(drones, ({ one }) => ({
  user: one(users, {
    fields: [drones.userId],
    references: [users.id],
  }),
  currentOrder: one(orders, {
    fields: [drones.currentOrderId],
    references: [orders.id],
  }),
}));

export type Drone = typeof drones.$inferSelect;
export type NewDrone = typeof drones.$inferInsert;

// Import orders here to avoid circular dependency
import { orders } from './orders.schema';
