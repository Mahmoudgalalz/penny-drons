import {
  Controller,
  Post,
  Get,
  Body,
  Param,
  UseGuards,
  ParseIntPipe,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
} from '@nestjs/swagger';
import { DronesService } from './drones.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { HeartbeatDto } from './dto/heartbeat.dto';
import { DeliverOrderDto } from './dto/deliver-order.dto';

@ApiTags('Drones')
@Controller('drones')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class DronesController {
  constructor(private readonly dronesService: DronesService) {}

  @Post('reserve-job')
  @Roles('drone')
  @ApiOperation({
    summary: 'Reserve nearest pending order',
    description: 'Find and reserve the nearest pending order within 50km',
  })
  @ApiResponse({ status: 200, description: 'Job reserved successfully' })
  @ApiResponse({ status: 404, description: 'Drone not found' })
  async reserveJob(@CurrentUser() user: { userId: number }) {
    return this.dronesService.reserveJob(user.userId);
  }

  @Post('grab-order/:orderId')
  @Roles('drone')
  @ApiOperation({
    summary: 'Pick up reserved order',
    description: 'Mark order as picked up and start delivery',
  })
  @ApiResponse({ status: 200, description: 'Order grabbed successfully' })
  @ApiResponse({ status: 404, description: 'Order not found' })
  async grabOrder(
    @CurrentUser() user: { userId: number },
    @Param('orderId', ParseIntPipe) orderId: number,
  ) {
    return this.dronesService.grabOrder(user.userId, orderId);
  }

  @Post('deliver-order/:orderId')
  @Roles('drone')
  @ApiOperation({
    summary: 'Complete order delivery',
    description: 'Mark order as delivered or failed',
  })
  @ApiResponse({ status: 200, description: 'Order delivered successfully' })
  @ApiResponse({ status: 404, description: 'Order not found' })
  async deliverOrder(
    @CurrentUser() user: { userId: number },
    @Param('orderId', ParseIntPipe) orderId: number,
    @Body() deliverDto: DeliverOrderDto,
  ) {
    return this.dronesService.deliverOrder(user.userId, orderId, deliverDto);
  }

  @Post('mark-broken')
  @Roles('drone')
  @ApiOperation({
    summary: 'Mark drone as broken',
    description:
      'Mark drone as broken and create handoff order if carrying a package',
  })
  @ApiResponse({ status: 200, description: 'Drone marked as broken' })
  async markBroken(@CurrentUser() user: { userId: number }) {
    return this.dronesService.markBroken(user.userId);
  }

  @Post('heartbeat')
  @Roles('drone')
  @ApiOperation({
    summary: 'Send drone heartbeat',
    description: 'Update drone location and get current status',
  })
  @ApiResponse({ status: 200, description: 'Heartbeat received' })
  async heartbeat(
    @CurrentUser() user: { userId: number },
    @Body() heartbeatDto: HeartbeatDto,
  ) {
    return this.dronesService.heartbeat(user.userId, heartbeatDto);
  }

  @Get('current-order')
  @Roles('drone')
  @ApiOperation({
    summary: 'Get current order details',
    description: 'Retrieve full details of currently assigned order',
  })
  @ApiResponse({ status: 200, description: 'Current order details' })
  async getCurrentOrder(@CurrentUser() user: { userId: number }) {
    return this.dronesService.getCurrentOrder(user.userId);
  }
}
