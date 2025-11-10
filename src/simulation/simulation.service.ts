import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import { drones, orders, orderHistory } from '../database/schema';
import { eq } from 'drizzle-orm';
import {
  calculateDistance,
  calculateBearing,
  moveTowards,
  calculateETA,
} from '../common/utils/distance.util';

@Injectable()
export class SimulationService implements OnModuleInit {
  private readonly logger = new Logger(SimulationService.name);
  private simulationInterval: NodeJS.Timeout | null = null;
  private readonly DRONE_SPEED_KM_PER_HOUR = 60;
  private readonly TICK_INTERVAL_MS = 5000; // 5 seconds
  private readonly MAX_ASSIGNMENT_DISTANCE_KM = 50;
  private readonly MOVEMENT_PER_TICK_KM = 0.5; // Drone moves 0.5km per tick
  private readonly ARRIVAL_THRESHOLD_KM = 0.1; // Consider arrived if within 100m

  constructor(private readonly databaseService: DatabaseService) {}

  onModuleInit() {
    this.logger.log('Drone Simulation Service initialized');
    // Start simulation after a short delay
    setTimeout(() => {
      this.startSimulation();
    }, 3000);
  }

  startSimulation() {
    if (this.simulationInterval) {
      this.logger.warn('Simulation already running');
      return;
    }
    this.logger.log('Seeding drones...');
    void this.seedDrones();

    this.logger.log('Starting drone simulation...');
    this.simulationInterval = setInterval(() => {
      this.simulationTick().catch((error) => {
        this.logger.error('Error in simulation tick', error);
      });
    }, this.TICK_INTERVAL_MS);
  }

  stopSimulation() {
    if (this.simulationInterval) {
      clearInterval(this.simulationInterval);
      this.simulationInterval = null;
      this.logger.log('Simulation stopped');
    }
  }

  private async simulationTick() {
    await this.autoAssignOrders();
    await this.moveDrones();
    await this.detectDeadDrones();
  }

  private async autoAssignOrders() {
    const db = this.databaseService.getDb();

    // Find all idle drones
    const idleDrones = await db.query.drones.findMany({
      where: eq(drones.status, 'idle'),
    });

    if (idleDrones.length === 0) {
      return;
    }

    // Find all pending orders
    const pendingOrders = await db.query.orders.findMany({
      where: eq(orders.status, 'pending'),
    });

    if (pendingOrders.length === 0) {
      return;
    }

    // Match drones to orders
    for (const drone of idleDrones) {
      let nearestOrder: (typeof pendingOrders)[0] | null = null;
      let minDistance = Infinity;

      for (const order of pendingOrders) {
        const distance = calculateDistance(
          drone.latitude,
          drone.longitude,
          order.originLatitude,
          order.originLongitude,
        );

        if (
          distance < minDistance &&
          distance <= this.MAX_ASSIGNMENT_DISTANCE_KM
        ) {
          // Check if order is still available
          const checkOrder = await db.query.orders.findFirst({
            where: eq(orders.id, order.id),
          });

          if (checkOrder && checkOrder.status === 'pending') {
            minDistance = distance;
            nearestOrder = order;
          }
        }
      }

      if (nearestOrder) {
        // Assign order to drone
        await db
          .update(orders)
          .set({
            status: 'reserved',
            assignedDroneId: drone.id,
            updatedAt: new Date(),
          })
          .where(eq(orders.id, nearestOrder.id));

        await db
          .update(drones)
          .set({
            status: 'assigned',
            currentOrderId: nearestOrder.id,
            updatedAt: new Date(),
          })
          .where(eq(drones.id, drone.id));

        await db.insert(orderHistory).values({
          orderId: nearestOrder.id,
          droneId: drone.id,
          status: 'reserved',
          latitude: drone.latitude,
          longitude: drone.longitude,
          notes: `Auto-assigned to drone ${drone.id}`,
        });

        this.logger.log(
          `Order ${nearestOrder.id} assigned to drone ${drone.id} (distance: ${minDistance.toFixed(2)}km)`,
        );
      }
    }
  }

  private async moveDrones() {
    const db = this.databaseService.getDb();

    // Find all drones that are assigned or delivering
    const activeDrones = await db.query.drones.findMany();

    for (const drone of activeDrones) {
      if (
        drone.status !== 'assigned' &&
        drone.status !== 'delivering' &&
        drone.status !== 'idle'
      ) {
        continue;
      }

      if (!drone.currentOrderId) {
        continue;
      }

      const order = await db.query.orders.findFirst({
        where: eq(orders.id, drone.currentOrderId),
      });

      if (!order) {
        continue;
      }

      // Determine target location
      let targetLat: number;
      let targetLon: number;

      if (order.status === 'reserved') {
        // Moving to pickup location
        targetLat = order.originLatitude;
        targetLon = order.originLongitude;
      } else if (
        order.status === 'picked_up' ||
        order.status === 'in_transit'
      ) {
        // Moving to destination
        targetLat = order.destinationLatitude;
        targetLon = order.destinationLongitude;
      } else {
        continue;
      }

      // Calculate distance to target
      const distance = calculateDistance(
        drone.latitude,
        drone.longitude,
        targetLat,
        targetLon,
      );

      // Check if arrived
      if (distance <= this.ARRIVAL_THRESHOLD_KM) {
        await this.handleArrival(drone, order);
      } else {
        // Move towards target
        const bearing = calculateBearing(
          drone.latitude,
          drone.longitude,
          targetLat,
          targetLon,
        );

        const newPosition = moveTowards(
          drone.latitude,
          drone.longitude,
          Math.min(this.MOVEMENT_PER_TICK_KM, distance),
          bearing,
        );

        await db
          .update(drones)
          .set({
            latitude: newPosition.latitude,
            longitude: newPosition.longitude,
            lastHeartbeat: new Date(),
            updatedAt: new Date(),
          })
          .where(eq(drones.id, drone.id));

        const eta = calculateETA(distance, this.DRONE_SPEED_KM_PER_HOUR);
        this.logger.debug(
          `Drone ${drone.id} moving towards ${order.status === 'reserved' ? 'pickup' : 'destination'} (${distance.toFixed(2)}km remaining, ETA: ${eta.toFixed(1)}min)`,
        );
      }
    }
  }

  private async handleArrival(
    drone: typeof drones.$inferSelect,
    order: typeof orders.$inferSelect,
  ) {
    const db = this.databaseService.getDb();

    if (order.status === 'reserved') {
      // Arrived at pickup location - grab the order
      await db
        .update(orders)
        .set({
          status: 'picked_up',
          updatedAt: new Date(),
        })
        .where(eq(orders.id, order.id));

      await db
        .update(drones)
        .set({
          status: 'delivering',
          updatedAt: new Date(),
        })
        .where(eq(drones.id, drone.id));

      await db.insert(orderHistory).values({
        orderId: order.id,
        droneId: drone.id,
        status: 'picked_up',
        latitude: drone.latitude,
        longitude: drone.longitude,
        notes: 'Auto picked up by drone',
      });

      this.logger.log(`Drone ${drone.id} picked up order ${order.id}`);
    } else if (order.status === 'picked_up' || order.status === 'in_transit') {
      // Arrived at destination - deliver the order
      await db
        .update(orders)
        .set({
          status: 'delivered',
          deliveredAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(orders.id, order.id));

      await db
        .update(drones)
        .set({
          status: 'idle',
          currentOrderId: null,
          updatedAt: new Date(),
        })
        .where(eq(drones.id, drone.id));

      await db.insert(orderHistory).values({
        orderId: order.id,
        droneId: drone.id,
        status: 'delivered',
        latitude: drone.latitude,
        longitude: drone.longitude,
        notes: 'Auto delivered by drone',
      });

      this.logger.log(`Drone ${drone.id} delivered order ${order.id}`);
    }
  }

  private async detectDeadDrones() {
    const db = this.databaseService.getDb();

    const allDrones = await db.query.drones.findMany();
    const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000);

    for (const drone of allDrones) {
      if (drone.status !== 'broken' && drone.lastHeartbeat < fiveMinutesAgo) {
        this.logger.warn(
          `Drone ${drone.id} is not responding (last heartbeat: ${drone.lastHeartbeat.toLocaleString()})`,
        );
        // Could auto-mark as broken here if desired
      }
    }
  }

  // Helper method to seed initial drones for testing
  async seedDrones(count: number = 5) {
    const db = this.databaseService.getDb();
    const { users } = await import('../database/schema');

    const dronePositions = [
      { lat: 30.0444, lon: 31.2357 }, // Cairo
      { lat: 31.2001, lon: 29.9187 }, // Alexandria
      { lat: 25.6872, lon: 32.6396 }, // Luxor
      { lat: 27.1809, lon: 31.1837 }, // Assiut
      { lat: 26.8206, lon: 30.8025 }, // Sohag
    ];

    for (let i = 0; i < count; i++) {
      const pos = dronePositions[i % dronePositions.length];

      // Create drone user
      const [user] = await db
        .insert(users)
        .values({
          name: `Drone-${i + 1}`,
          type: 'drone',
        })
        .returning();

      // Create drone
      await db.insert(drones).values({
        userId: user.id,
        latitude: pos.lat + (Math.random() - 0.5) * 0.5, // Add some randomness
        longitude: pos.lon + (Math.random() - 0.5) * 0.5,
        status: 'idle',
      });
    }

    this.logger.log(`Seeded ${count} drones`);
  }
}
