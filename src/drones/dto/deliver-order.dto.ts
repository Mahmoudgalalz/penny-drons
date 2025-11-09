import { ApiProperty } from '@nestjs/swagger';
import { IsIn } from 'class-validator';

export class DeliverOrderDto {
  @ApiProperty({
    description: 'Delivery status',
    enum: ['delivered', 'failed'],
    example: 'delivered',
  })
  @IsIn(['delivered', 'failed'])
  status: 'delivered' | 'failed';
}
