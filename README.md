# 🚁 Drone Delivery Management System

A comprehensive NestJS-based backend for managing drone delivery operations with automated simulation, real-time tracking, and intelligent job assignment.

## Demo Simulation

![Demo Simulation](./image.png)

## 🌟 Features

- **JWT Authentication** with role-based access control (Admin, End User, Drone)
- **Automated Drone Simulation** with intelligent order assignment based on proximity
- **Real-time Tracking** with ETA calculations using Haversine formula
- **Drone Failure Handling** with automatic handoff creation
- **Order Management** with complete lifecycle tracking
- **Admin Dashboard APIs** for system monitoring and control
- **Swagger Documentation** for easy API exploration
- **SQLite Database** with Drizzle ORM for type-safe queries

## 📚 Tech Stack

- **Framework**: NestJS 11
- **Database**: SQLite with Drizzle ORM
- **Authentication**: JWT with Passport
- **Validation**: class-validator & class-transformer
- **Documentation**: Swagger/OpenAPI
- **Language**: TypeScript
- **Containerization**: Docker & Docker Compose

## 🚀 Quick Start

### Option 1: Docker (Recommended)

```bash
# Build and run with Docker Compose
docker-compose up -d

# Or build and run manually
docker build -t penny-drons .
docker run -p 3000:3000 -e DATABASE_URL=/app/data/drone-delivery.db penny-drons
```

### Option 2: Local Development

#### 1. Installation

```bash
pnpm install
```

#### 2. Database Setup

Create and push the database schema:

```bash
pnpm run db:push
```

This will create the SQLite database with all required tables.

#### 3. Start the Application

```bash
# Development mode with hot reload
pnpm run start:dev

# Production mode
pnpm run build
pnpm run start:prod
```

The application will start on `http://localhost:3000`

### 4. Access Swagger Documentation

Open your browser and navigate to:
```
http://localhost:3000/api
```

## 📖 API Overview

### Authentication (`/auth`)
- `POST /auth/login` - Login or register a user (no password required for demo)

### Drones (`/drones`) - Requires `drone` role
- `POST /drones/reserve-job` - Find and reserve nearest pending order
- `POST /drones/grab-order/:orderId` - Pick up reserved order
- `POST /drones/deliver-order/:orderId` - Complete delivery
- `POST /drones/mark-broken` - Mark drone as broken (creates handoff if carrying package)
- `POST /drones/heartbeat` - Update drone location and get status
- `GET /drones/current-order` - Get current order details

### Orders (`/orders`) - Requires `enduser` role
- `POST /orders` - Create new delivery order
- `GET /orders` - List user's orders
- `GET /orders/:orderId` - Get order details with tracking
- `DELETE /orders/:orderId` - Withdraw pending/reserved order

### Admin (`/admin`) - Requires `admin` role
- `GET /admin/orders` - List all orders with pagination
- `PATCH /admin/orders/:orderId` - Update order coordinates
- `GET /admin/drones` - List all drones with status
- `PATCH /admin/drones/:droneId/status` - Update drone status

## 🔐 Authentication Flow

1. **Login/Register**:
```bash
curl -X POST http://localhost:3000/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "name": "JohnDoe",
    "type": "enduser"
  }'
```

2. **Use the returned token** in subsequent requests:
```bash
curl -X GET http://localhost:3000/orders \
  -H "Authorization: Bearer YOUR_TOKEN_HERE"
```

## 🎯 Usage Examples

### Create an Order (End User)

```bash
curl -X POST http://localhost:3000/orders \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "origin_lat": 30.0444,
    "origin_lng": 31.2357,
    "dest_lat": 31.2001,
    "dest_lng": 29.9187
  }'
```

### Drone Heartbeat

```bash
curl -X POST http://localhost:3000/drones/heartbeat \
  -H "Authorization: Bearer DRONE_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "latitude": 30.0444,
    "longitude": 31.2357
  }'
```

## 🤖 Automated Simulation

The system includes an automated drone simulation service that:

1. **Auto-assigns orders** to idle drones within 50km radius
2. **Simulates movement** towards pickup and delivery locations
3. **Automatically picks up** orders when drones reach origin
4. **Automatically delivers** orders when drones reach destination
5. **Detects dead drones** (no heartbeat for 5+ minutes)

The simulation runs every 5 seconds and requires no manual intervention.

## 🐳 Docker Usage

### Docker Compose (Recommended)

```bash
# Start the application
docker-compose up -d

# View logs
docker-compose logs -f

# Stop the application
docker-compose down

# Rebuild and restart
docker-compose up -d --build
```

### Manual Docker Commands

```bash
# Build the image
docker build -t penny-drons .

# Run the container
docker run -d \
  --name penny-drons \
  -p 3000:3000 \
  -v $(pwd)/data:/app/data \
  -e DATABASE_URL=/app/data/drone-delivery.db \
  -e JWT_SECRET=your-super-secret-key \
  penny-drons

# View logs
docker logs -f penny-drons

# Stop and remove container
docker stop penny-drons && docker rm penny-drons
```

### Docker Features

- **Multi-stage build** for optimized production images
- **Non-root user** for enhanced security
- **Health checks** for container monitoring
- **Persistent data volume** for SQLite database
- **Environment-based configuration**

## 🗃️ Database Commands

```bash
# Generate migration files
pnpm run db:generate

# Push schema changes to database
pnpm run db:push

# Open Drizzle Studio (database GUI)
pnpm run db:studio

# Run migrations
pnpm run db:migrate
```

**Note**: For Docker deployments, database operations should be run from within the container:

```bash
# Enter container
docker-compose exec penny-drons sh

# Run database commands
pnpm run db:push
```

## 📊 Order Status Flow

```
pending → reserved → picked_up → delivered
          ↓
       withdrawn (user cancels)
          ↓
        failed (drone breaks)
```

## 🏗️ Project Structure

```
src/
├── auth/              # JWT authentication & strategies
├── users/             # User management (auto-created)
├── drones/            # Drone operations & endpoints
├── orders/            # Order management for end users
├── admin/             # Admin operations
├── simulation/        # Automated drone simulation
├── database/          # Drizzle ORM setup & schemas
│   └── schema/        # Database table definitions
├── common/
│   ├── guards/        # JWT & role-based guards
│   ├── decorators/    # Custom decorators
│   └── utils/         # Helper functions (Haversine, ETA, etc.)
└── main.ts            # Application entry point
```

## 🔧 Configuration

Create a `.env` file in the root directory:

```env
PORT=3000
DATABASE_URL=./drone-delivery.db
JWT_SECRET=your-super-secret-key
```

## 🧪 Testing

```bash
# Unit tests
pnpm run test

# E2E tests
pnpm run test:e2e

# Test coverage
pnpm run test:cov
```

## 🌐 Key Algorithms

### Haversine Distance Formula
Calculates great-circle distance between two GPS coordinates for accurate distance measurement.

### Bearing Calculation
Determines the direction from one point to another for drone navigation.

### ETA Calculation
Estimates delivery time based on distance and drone speed (default: 60 km/h).

### Auto-Assignment Logic
- Finds idle drones
- Calculates distances to all pending orders
- Assigns nearest order within 50km radius
- Uses FIFO for tiebreakers
