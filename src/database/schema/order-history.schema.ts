import { sqliteTable, text, integer, real } from 'drizzle-orm/sqlite-core';
import { sql, relations } from 'drizzle-orm';
import { orders } from './orders.schema';
import { drones } from './drones.schema';

export const orderHistory = sqliteTable('order_history', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  orderId: integer('order_id')
    .notNull()
    .references(() => orders.id),
  droneId: integer('drone_id').references(() => drones.id),
  status: text('status').notNull(),
  latitude: real('latitude'),
  longitude: real('longitude'),
  notes: text('notes'),
  timestamp: integer('timestamp', { mode: 'timestamp' })
    .notNull()
    .default(sql`(unixepoch())`),
});

export const orderHistoryRelations = relations(orderHistory, ({ one }) => ({
  order: one(orders, {
    fields: [orderHistory.orderId],
    references: [orders.id],
  }),
  drone: one(drones, {
    fields: [orderHistory.droneId],
    references: [drones.id],
  }),
}));

export type OrderHistory = typeof orderHistory.$inferSelect;
export type NewOrderHistory = typeof orderHistory.$inferInsert;
