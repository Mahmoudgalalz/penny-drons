import {
  Controller,
  Get,
  Patch,
  Body,
  Param,
  Query,
  UseGuards,
  ParseIntPipe,
  ValidationPipe,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiQuery,
} from '@nestjs/swagger';
import { AdminService } from './admin.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { UpdateOrderDto } from './dto/update-order.dto';
import { UpdateDroneStatusDto } from './dto/update-drone-status.dto';
import { OrderStatus } from 'src/database/schema';

@ApiTags('Admin')
@Controller('admin')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
@Roles('admin')
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Get('orders')
  @ApiOperation({
    summary: 'Get all orders',
    description: 'Get all orders with pagination and filters',
  })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({
    name: 'status',
    required: false,
    type: 'Enum<OrderStatus>',
    description: 'Order status',
    default: 'pending',
  })
  @ApiResponse({ status: 200, description: 'Orders retrieved successfully' })
  async getAllOrders(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('status', new ValidationPipe({ transform: true }))
    status?: OrderStatus,
  ) {
    return this.adminService.getAllOrders(
      page ? parseInt(page) : 1,
      limit ? parseInt(limit) : 20,
      status,
    );
  }

  @Patch('orders/:orderId')
  @ApiOperation({
    summary: 'Update order',
    description: 'Update order coordinates',
  })
  @ApiResponse({ status: 200, description: 'Order updated successfully' })
  @ApiResponse({ status: 404, description: 'Order not found' })
  async updateOrder(
    @Param('orderId', ParseIntPipe) orderId: number,
    @Body() updateDto: UpdateOrderDto,
  ) {
    return this.adminService.updateOrder(orderId, updateDto);
  }

  @Get('drones')
  @ApiOperation({
    summary: 'Get all drones',
    description: 'Get all drones with their status and current orders',
  })
  @ApiResponse({ status: 200, description: 'Drones retrieved successfully' })
  async getAllDrones() {
    return this.adminService.getAllDrones();
  }

  @Patch('drones/:droneId/status')
  @ApiOperation({
    summary: 'Update drone status',
    description: 'Mark drone as broken or fixed',
  })
  @ApiResponse({
    status: 200,
    description: 'Drone status updated successfully',
  })
  @ApiResponse({ status: 404, description: 'Drone not found' })
  async updateDroneStatus(
    @Param('droneId', ParseIntPipe) droneId: number,
    @Body() statusDto: UpdateDroneStatusDto,
  ) {
    return this.adminService.updateDroneStatus(droneId, statusDto);
  }
}
