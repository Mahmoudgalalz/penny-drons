import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import { drones, orders, orderHistory } from '../database/schema';
import { eq } from 'drizzle-orm';
import { HeartbeatDto } from './dto/heartbeat.dto';
import { DeliverOrderDto } from './dto/deliver-order.dto';
import { calculateDistance, calculateETA } from '../common/utils/distance.util';

@Injectable()
export class DronesService {
  constructor(private readonly databaseService: DatabaseService) {}

  async reserveJob(userId: number) {
    const db = this.databaseService.getDb();

    // Get or create drone for this user
    const drone = await db.query.drones.findFirst({
      where: eq(drones.userId, userId),
    });

    if (!drone) {
      throw new NotFoundException('Drone not registered for this user');
    }

    if (drone.status !== 'idle') {
      throw new BadRequestException('Drone is not idle');
    }

    // Find nearest pending order
    const pendingOrders = await db.query.orders.findMany({
      where: eq(orders.status, 'pending'),
    });

    if (pendingOrders.length === 0) {
      return { message: 'No pending orders available' };
    }

    // Calculate distance to all pending orders
    let nearestOrder: (typeof pendingOrders)[0] | null = null;
    let minDistance = Infinity;

    for (const order of pendingOrders) {
      const distance = calculateDistance(
        drone.latitude,
        drone.longitude,
        order.originLatitude,
        order.originLongitude,
      );

      if (distance < minDistance && distance <= 50) {
        // Within 50km
        minDistance = distance;
        nearestOrder = order;
      }
    }

    if (!nearestOrder) {
      return { message: 'No orders within range (50km)' };
    }

    // Reserve the order
    await db
      .update(orders)
      .set({
        status: 'reserved',
        assignedDroneId: drone.id,
        updatedAt: new Date(),
      })
      .where(eq(orders.id, nearestOrder.id));

    // Update drone status
    await db
      .update(drones)
      .set({
        status: 'assigned',
        currentOrderId: nearestOrder.id,
        updatedAt: new Date(),
      })
      .where(eq(drones.id, drone.id));

    // Add to order history
    await db.insert(orderHistory).values({
      orderId: nearestOrder.id,
      droneId: drone.id,
      status: 'reserved',
      latitude: drone.latitude,
      longitude: drone.longitude,
      notes: 'Order reserved by drone',
    });

    return {
      message: 'Order reserved successfully',
      order: nearestOrder,
      distance: minDistance,
      eta: calculateETA(minDistance),
    };
  }

  async grabOrder(userId: number, orderId: number) {
    const db = this.databaseService.getDb();

    const drone = await db.query.drones.findFirst({
      where: eq(drones.userId, userId),
    });

    if (!drone) {
      throw new NotFoundException('Drone not found');
    }

    const order = await db.query.orders.findFirst({
      where: eq(orders.id, orderId),
    });

    if (!order) {
      throw new NotFoundException('Order not found');
    }

    if (order.assignedDroneId !== drone.id) {
      throw new BadRequestException('Order not assigned to this drone');
    }

    if (order.status !== 'reserved') {
      throw new BadRequestException('Order is not in reserved status');
    }

    // Update order status
    await db
      .update(orders)
      .set({
        status: 'picked_up',
        updatedAt: new Date(),
      })
      .where(eq(orders.id, orderId));

    // Update drone status
    await db
      .update(drones)
      .set({
        status: 'delivering',
        updatedAt: new Date(),
      })
      .where(eq(drones.id, drone.id));

    // Add to order history
    await db.insert(orderHistory).values({
      orderId: orderId,
      droneId: drone.id,
      status: 'picked_up',
      latitude: drone.latitude,
      longitude: drone.longitude,
      notes: 'Order picked up by drone',
    });

    return {
      message: 'Order grabbed successfully',
      order,
    };
  }

  async deliverOrder(
    userId: number,
    orderId: number,
    deliverDto: DeliverOrderDto,
  ) {
    const db = this.databaseService.getDb();

    const drone = await db.query.drones.findFirst({
      where: eq(drones.userId, userId),
    });

    if (!drone) {
      throw new NotFoundException('Drone not found');
    }

    const order = await db.query.orders.findFirst({
      where: eq(orders.id, orderId),
    });

    if (!order) {
      throw new NotFoundException('Order not found');
    }

    if (order.assignedDroneId !== drone.id) {
      throw new BadRequestException('Order not assigned to this drone');
    }

    const now = new Date();

    // Update order status
    await db
      .update(orders)
      .set({
        status: deliverDto.status,
        deliveredAt: now,
        updatedAt: now,
      })
      .where(eq(orders.id, orderId));

    // Update drone status
    await db
      .update(drones)
      .set({
        status: 'idle',
        currentOrderId: null,
        updatedAt: now,
      })
      .where(eq(drones.id, drone.id));

    // Add to order history
    await db.insert(orderHistory).values({
      orderId: orderId,
      droneId: drone.id,
      status: deliverDto.status,
      latitude: drone.latitude,
      longitude: drone.longitude,
      notes:
        deliverDto.status === 'delivered'
          ? 'Order delivered successfully'
          : 'Order delivery failed',
    });

    return {
      message: `Order ${deliverDto.status} successfully`,
      order,
    };
  }

  async markBroken(userId: number) {
    const db = this.databaseService.getDb();

    const drone = await db.query.drones.findFirst({
      where: eq(drones.userId, userId),
    });

    if (!drone) {
      throw new NotFoundException('Drone not found');
    }

    // If drone has a current order, create handoff order
    let handoffOrder: typeof orders.$inferSelect | null = null;
    if (drone.currentOrderId) {
      const currentOrder = await db.query.orders.findFirst({
        where: eq(orders.id, drone.currentOrderId),
      });

      if (currentOrder && currentOrder.status !== 'delivered') {
        // Create handoff order at drone's current location
        const [newOrder] = await db
          .insert(orders)
          .values({
            userId: currentOrder.userId,
            originLatitude: drone.latitude,
            originLongitude: drone.longitude,
            destinationLatitude: currentOrder.destinationLatitude,
            destinationLongitude: currentOrder.destinationLongitude,
            status: 'pending',
            pickupLocationType: 'broken_drone',
            previousDroneId: drone.id,
          })
          .returning();

        handoffOrder = newOrder;

        // Update original order
        await db
          .update(orders)
          .set({
            status: 'failed',
            updatedAt: new Date(),
          })
          .where(eq(orders.id, currentOrder.id));

        // Add to order history
        await db.insert(orderHistory).values({
          orderId: currentOrder.id,
          droneId: drone.id,
          status: 'failed',
          latitude: drone.latitude,
          longitude: drone.longitude,
          notes: 'Drone broke down, handoff order created',
        });
      }
    }

    // Mark drone as broken
    await db
      .update(drones)
      .set({
        status: 'broken',
        currentOrderId: null,
        updatedAt: new Date(),
      })
      .where(eq(drones.id, drone.id));

    return {
      message: 'Drone marked as broken',
      handoffOrder,
    };
  }

  async heartbeat(userId: number, heartbeatDto: HeartbeatDto) {
    const db = this.databaseService.getDb();

    const drone = await db.query.drones.findFirst({
      where: eq(drones.userId, userId),
    });

    if (!drone) {
      throw new NotFoundException('Drone not found');
    }

    // Update drone location and heartbeat
    await db
      .update(drones)
      .set({
        latitude: heartbeatDto.latitude,
        longitude: heartbeatDto.longitude,
        lastHeartbeat: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(drones.id, drone.id));

    // Get current order details if any
    let currentOrder: Awaited<ReturnType<typeof db.query.orders.findFirst>> | null = null;
    let eta: number | null = null;

    if (drone.currentOrderId) {
      currentOrder = await db.query.orders.findFirst({
        where: eq(orders.id, drone.currentOrderId),
      });

      if (currentOrder) {
        const targetLat =
          currentOrder.status === 'reserved' ||
          currentOrder.status === 'picked_up'
            ? currentOrder.originLatitude
            : currentOrder.destinationLatitude;
        const targetLon =
          currentOrder.status === 'reserved' ||
          currentOrder.status === 'picked_up'
            ? currentOrder.originLongitude
            : currentOrder.destinationLongitude;

        const distance = calculateDistance(
          heartbeatDto.latitude,
          heartbeatDto.longitude,
          targetLat,
          targetLon,
        );
        eta = calculateETA(distance);
      }
    }

    // Get nearby pending orders
    const pendingOrders = await db.query.orders.findMany({
      where: eq(orders.status, 'pending'),
      limit: 5,
    });

    const nearbyOrders = pendingOrders
      .map((order) => ({
        ...order,
        distance: calculateDistance(
          heartbeatDto.latitude,
          heartbeatDto.longitude,
          order.originLatitude,
          order.originLongitude,
        ),
      }))
      .filter((order) => order.distance <= 50)
      .sort((a, b) => a.distance - b.distance);

    return {
      message: 'Heartbeat received',
      drone: {
        id: drone.id,
        status: drone.status,
        latitude: heartbeatDto.latitude,
        longitude: heartbeatDto.longitude,
      },
      currentOrder,
      eta,
      nearbyOrders,
    };
  }

  async getCurrentOrder(userId: number) {
    const db = this.databaseService.getDb();

    const drone = await db.query.drones.findFirst({
      where: eq(drones.userId, userId),
    });

    if (!drone) {
      throw new NotFoundException('Drone not found');
    }

    if (!drone.currentOrderId) {
      return { message: 'No current order' };
    }

    const order = await db.query.orders.findFirst({
      where: eq(orders.id, drone.currentOrderId),
      with: {
        user: true,
      },
    });

    if (!order) {
      return { message: 'No current order' };
    }

    // Calculate ETA
    const targetLat =
      order.status === 'reserved' || order.status === 'picked_up'
        ? order.originLatitude
        : order.destinationLatitude;
    const targetLon =
      order.status === 'reserved' || order.status === 'picked_up'
        ? order.originLongitude
        : order.destinationLongitude;

    const distance = calculateDistance(
      drone.latitude,
      drone.longitude,
      targetLat,
      targetLon,
    );
    const eta = calculateETA(distance);

    return {
      order,
      drone: {
        latitude: drone.latitude,
        longitude: drone.longitude,
      },
      distance,
      eta,
    };
  }
}
