import {
  Controller,
  Post,
  Get,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  ParseIntPipe,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiQuery,
} from '@nestjs/swagger';
import { OrdersService } from './orders.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { CreateOrderDto } from './dto/create-order.dto';

@ApiTags('Orders')
@Controller('orders')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Post()
  @Roles('enduser')
  @ApiOperation({
    summary: 'Create new order',
    description: 'Create a new delivery order',
  })
  @ApiResponse({ status: 201, description: 'Order created successfully' })
  async createOrder(
    @CurrentUser() user: { userId: number },
    @Body() createOrderDto: CreateOrderDto,
  ) {
    return this.ordersService.createOrder(user.userId, createOrderDto);
  }

  @Delete(':orderId')
  @Roles('enduser')
  @ApiOperation({
    summary: 'Withdraw order',
    description: 'Withdraw a pending or reserved order',
  })
  @ApiResponse({ status: 200, description: 'Order withdrawn successfully' })
  @ApiResponse({ status: 404, description: 'Order not found' })
  async deleteOrder(
    @CurrentUser() user: { userId: number },
    @Param('orderId', ParseIntPipe) orderId: number,
  ) {
    return this.ordersService.deleteOrder(user.userId, orderId);
  }

  @Get(':orderId')
  @Roles('enduser')
  @ApiOperation({
    summary: 'Get order details',
    description: 'Get full details of an order including history and tracking',
  })
  @ApiResponse({ status: 200, description: 'Order details retrieved' })
  @ApiResponse({ status: 404, description: 'Order not found' })
  async getOrder(
    @CurrentUser() user: { userId: number },
    @Param('orderId', ParseIntPipe) orderId: number,
  ) {
    return this.ordersService.getOrder(user.userId, orderId);
  }

  @Get()
  @Roles('enduser')
  @ApiOperation({
    summary: 'Get all orders',
    description: 'Get all orders for the current user',
  })
  @ApiQuery({
    name: 'status',
    required: false,
    description: 'Filter by order status',
  })
  @ApiResponse({ status: 200, description: 'Orders retrieved successfully' })
  async getOrders(
    @CurrentUser() user: { userId: number },
    @Query('status') status?: string,
  ) {
    return this.ordersService.getOrders(user.userId, status);
  }
}
