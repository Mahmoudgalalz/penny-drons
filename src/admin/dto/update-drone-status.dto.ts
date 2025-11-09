import { ApiProperty } from '@nestjs/swagger';
import { IsIn } from 'class-validator';

export class UpdateDroneStatusDto {
  @ApiProperty({
    description: 'Drone status',
    enum: ['idle', 'broken'],
    example: 'idle',
  })
  @IsIn(['idle', 'broken'])
  status: 'idle' | 'broken';
}
