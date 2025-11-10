import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import { orders, orderHistory } from '../database/schema';
import { eq, and } from 'drizzle-orm';
import { CreateOrderDto } from './dto/create-order.dto';
import { calculateDistance, calculateETA } from '../common/utils/distance.util';

@Injectable()
export class OrdersService {
  constructor(private readonly databaseService: DatabaseService) {}

  async createOrder(userId: number, createOrderDto: CreateOrderDto) {
    const db = this.databaseService.getDb();

    // Calculate estimated delivery time
    const distance = calculateDistance(
      createOrderDto.origin_lat,
      createOrderDto.origin_lng,
      createOrderDto.dest_lat,
      createOrderDto.dest_lng,
    );
    const eta = calculateETA(distance);

    const [order] = await db
      .insert(orders)
      .values({
        userId,
        originLatitude: createOrderDto.origin_lat,
        originLongitude: createOrderDto.origin_lng,
        destinationLatitude: createOrderDto.dest_lat,
        destinationLongitude: createOrderDto.dest_lng,
        status: 'pending',
        estimatedDeliveryTime: Math.round(eta),
      })
      .returning();

    // Add to order history
    await db.insert(orderHistory).values({
      orderId: order.id,
      status: 'pending',
      latitude: createOrderDto.origin_lat,
      longitude: createOrderDto.origin_lng,
      notes: 'Order created',
    });

    return {
      message: 'Order created successfully',
      order,
      estimatedDeliveryTime: Math.round(eta),
      distance,
    };
  }

  async deleteOrder(userId: number, orderId: number) {
    const db = this.databaseService.getDb();

    const order = await db.query.orders.findFirst({
      where: eq(orders.id, orderId),
    });

    if (!order) {
      throw new NotFoundException('Order not found');
    }

    if (order.userId !== userId) {
      throw new ForbiddenException('You can only delete your own orders');
    }

    if (
      order.status !== 'pending' &&
      order.status !== 'reserved'
    ) {
      throw new BadRequestException(
        'Can only withdraw orders that are pending or reserved',
      );
    }

    // Mark as withdrawn
    await db
      .update(orders)
      .set({
        status: 'withdrawn',
        updatedAt: new Date(),
      })
      .where(eq(orders.id, orderId));

    // If order was assigned to a drone, free the drone
    if (order.assignedDroneId && order.status === 'reserved') {
      const { drones } = await import('../database/schema');
      await db
        .update(drones)
        .set({
          status: 'idle',
          currentOrderId: null,
          updatedAt: new Date(),
        })
        .where(eq(drones.id, order.assignedDroneId));
    }

    // Add to order history
    await db.insert(orderHistory).values({
      orderId: orderId,
      status: 'withdrawn',
      notes: 'Order withdrawn by user',
    });

    return {
      message: 'Order withdrawn successfully',
    };
  }

  async getOrder(userId: number, orderId: number) {
    const db = this.databaseService.getDb();

    const order = await db.query.orders.findFirst({
      where: eq(orders.id, orderId),
      with: {
        assignedDrone: true,
      },
    });

    if (!order) {
      throw new NotFoundException('Order not found');
    }

    if (order.userId !== userId) {
      throw new ForbiddenException('You can only view your own orders');
    }

    // Get order history
    const history = await db.query.orderHistory.findMany({
      where: eq(orderHistory.orderId, orderId),
      orderBy: (orderHistory, { asc }) => [asc(orderHistory.timestamp)],
    });

    // Calculate real-time ETA if assigned
    let currentETA: number | null = null;
    let droneLocation: { latitude: number; longitude: number } | null = null;

    if (
      order.assignedDrone &&
      (order.status === 'reserved' ||
        order.status === 'picked_up' ||
        order.status === 'in_transit')
    ) {
      droneLocation = {
        latitude: order.assignedDrone.latitude,
        longitude: order.assignedDrone.longitude,
      };

      const targetLat =
        order.status === 'reserved'
          ? order.originLatitude
          : order.destinationLatitude;
      const targetLon =
        order.status === 'reserved'
          ? order.originLongitude
          : order.destinationLongitude;

      const distance = calculateDistance(
        order.assignedDrone.latitude,
        order.assignedDrone.longitude,
        targetLat,
        targetLon,
      );
      currentETA = calculateETA(distance);
    }

    return {
      order,
      droneLocation,
      currentETA,
      history,
    };
  }

  async getOrders(userId: number, status?: string) {
    const db = this.databaseService.getDb();

    let whereCondition = eq(orders.userId, userId);

    if (status) {
      whereCondition = and(
        eq(orders.userId, userId),
        eq(orders.status, status as any),
      ) as any;
    }

    const userOrders = await db.query.orders.findMany({
      where: whereCondition,
      with: {
        assignedDrone: true,
      },
      orderBy: (orders, { desc }) => [desc(orders.createdAt)],
    });

    return {
      orders: userOrders,
      count: userOrders.length,
    };
  }
}
