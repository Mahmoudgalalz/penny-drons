export * from './users.schema';
export * from './drones.schema';
export * from './orders.schema';
export * from './order-history.schema';

// Export relations
import { dronesRelations } from './drones.schema';
import { ordersRelations } from './orders.schema';
import { orderHistoryRelations } from './order-history.schema';

export { dronesRelations, ordersRelations, orderHistoryRelations };
