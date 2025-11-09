import { sqliteTable, text, integer, real } from 'drizzle-orm/sqlite-core';
import { sql, relations } from 'drizzle-orm';
import { users } from './users.schema';
import { drones } from './drones.schema';

export const orders = sqliteTable('orders', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  userId: integer('user_id')
    .notNull()
    .references(() => users.id),
  originLatitude: real('origin_latitude').notNull(),
  originLongitude: real('origin_longitude').notNull(),
  destinationLatitude: real('destination_latitude').notNull(),
  destinationLongitude: real('destination_longitude').notNull(),
  status: text('status', {
    enum: [
      'pending',
      'reserved',
      'picked_up',
      'in_transit',
      'delivered',
      'failed',
      'withdrawn',
    ],
  })
    .notNull()
    .default('pending'),
  assignedDroneId: integer('assigned_drone_id').references(() => drones.id),
  pickupLocationType: text('pickup_location_type', {
    enum: ['origin', 'broken_drone'],
  }).default('origin'),
  previousDroneId: integer('previous_drone_id').references(() => drones.id),
  estimatedDeliveryTime: integer('estimated_delivery_time'),
  createdAt: integer('created_at', { mode: 'timestamp' })
    .notNull()
    .default(sql`(unixepoch())`),
  updatedAt: integer('updated_at', { mode: 'timestamp' })
    .notNull()
    .default(sql`(unixepoch())`),
  deliveredAt: integer('delivered_at', { mode: 'timestamp' }),
});

export const ordersRelations = relations(orders, ({ one }) => ({
  user: one(users, {
    fields: [orders.userId],
    references: [users.id],
  }),
  assignedDrone: one(drones, {
    fields: [orders.assignedDroneId],
    references: [drones.id],
  }),
  previousDrone: one(drones, {
    fields: [orders.previousDroneId],
    references: [drones.id],
  }),
}));

export type Order = typeof orders.$inferSelect;
export type OrderStatus = Order['status'];
export type NewOrder = typeof orders.$inferInsert;
