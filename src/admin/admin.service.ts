import { Injectable, NotFoundException } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import { orders, drones, orderHistory } from '../database/schema';
import { eq, desc } from 'drizzle-orm';
import { UpdateOrderDto } from './dto/update-order.dto';
import { UpdateDroneStatusDto } from './dto/update-drone-status.dto';
import { calculateDistance, calculateETA } from '../common/utils/distance.util';
import { OrderStatus } from '../database/schema/orders.schema';

@Injectable()
export class AdminService {
  constructor(private readonly databaseService: DatabaseService) {}

  async getAllOrders(
    page: number = 1,
    limit: number = 20,
    status?: OrderStatus,
  ) {
    const db = this.databaseService.getDb();
    const offset = (page - 1) * limit;

    let whereCondition: ReturnType<typeof eq> | undefined;
    if (status) {
      whereCondition = eq(orders.status, status);
    }

    const allOrders = await db.query.orders.findMany({
      where: whereCondition,
      with: {
        assignedDrone: {
          with: {
            user: true,
          },
        },
        user: true,
      },
      orderBy: desc(orders.createdAt),
      limit,
      offset,
    });

    return {
      orders: allOrders,
      page,
      limit,
      count: allOrders.length,
    };
  }

  async updateOrder(orderId: number, updateDto: UpdateOrderDto) {
    const db = this.databaseService.getDb();

    const order = await db.query.orders.findFirst({
      where: eq(orders.id, orderId),
    });

    if (!order) {
      throw new NotFoundException('Order not found');
    }

    const updates: {
      updatedAt: Date;
      originLatitude?: number;
      originLongitude?: number;
      destinationLatitude?: number;
      destinationLongitude?: number;
      estimatedDeliveryTime?: number;
    } = {
      updatedAt: new Date(),
    };

    if (updateDto.origin_latitude !== undefined) {
      updates.originLatitude = updateDto.origin_latitude;
    }
    if (updateDto.origin_longitude !== undefined) {
      updates.originLongitude = updateDto.origin_longitude;
    }
    if (updateDto.destination_latitude !== undefined) {
      updates.destinationLatitude = updateDto.destination_latitude;
    }
    if (updateDto.destination_longitude !== undefined) {
      updates.destinationLongitude = updateDto.destination_longitude;
    }

    // Recalculate ETA if coordinates changed
    if (Object.keys(updates).length > 1) {
      const originLat = updates.originLatitude ?? order.originLatitude;
      const originLng = updates.originLongitude ?? order.originLongitude;
      const destLat = updates.destinationLatitude ?? order.destinationLatitude;
      const destLng =
        updates.destinationLongitude ?? order.destinationLongitude;

      const distance = calculateDistance(
        originLat,
        originLng,
        destLat,
        destLng,
      );
      updates.estimatedDeliveryTime = Math.round(calculateETA(distance));
    }

    await db.update(orders).set(updates).where(eq(orders.id, orderId));

    // Add to order history
    await db.insert(orderHistory).values({
      orderId: orderId,
      status: order.status,
      notes: 'Order coordinates updated by admin',
    });

    const updatedOrder = await db.query.orders.findFirst({
      where: eq(orders.id, orderId),
    });

    return {
      message: 'Order updated successfully',
      order: updatedOrder,
    };
  }

  async getAllDrones() {
    const db = this.databaseService.getDb();

    const allDrones = await db.query.drones.findMany({
      with: {
        user: true,
        currentOrder: true,
      },
      orderBy: desc(drones.updatedAt),
    });

    return {
      drones: allDrones,
      count: allDrones.length,
    };
  }

  async updateDroneStatus(droneId: number, statusDto: UpdateDroneStatusDto) {
    const db = this.databaseService.getDb();

    const drone = await db.query.drones.findFirst({
      where: eq(drones.id, droneId),
    });

    if (!drone) {
      throw new NotFoundException('Drone not found');
    }

    if (statusDto.status === 'broken') {
      // If drone has a current order, create handoff
      if (drone.currentOrderId) {
        const currentOrder = await db.query.orders.findFirst({
          where: eq(orders.id, drone.currentOrderId),
        });

        if (currentOrder && currentOrder.status !== 'delivered') {
          // Create handoff order
          await db.insert(orders).values({
            userId: currentOrder.userId,
            originLatitude: drone.latitude,
            originLongitude: drone.longitude,
            destinationLatitude: currentOrder.destinationLatitude,
            destinationLongitude: currentOrder.destinationLongitude,
            status: 'pending',
            pickupLocationType: 'broken_drone',
            previousDroneId: drone.id,
          });

          // Mark original order as failed
          await db
            .update(orders)
            .set({
              status: 'failed',
              updatedAt: new Date(),
            })
            .where(eq(orders.id, currentOrder.id));
        }
      }
    }

    // Update drone status
    await db
      .update(drones)
      .set({
        status: statusDto.status,
        currentOrderId:
          statusDto.status === 'idle' ? null : drone.currentOrderId,
        updatedAt: new Date(),
      })
      .where(eq(drones.id, droneId));

    const updatedDrone = await db.query.drones.findFirst({
      where: eq(drones.id, droneId),
    });

    return {
      message: 'Drone status updated successfully',
      drone: updatedDrone,
    };
  }
}
