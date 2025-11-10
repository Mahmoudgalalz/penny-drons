import { ApiProperty } from '@nestjs/swagger';
import { IsNumber, Min, Max } from 'class-validator';

export class CreateOrderDto {
  @ApiProperty({
    description: 'Origin latitude',
    example: 30.0444,
    minimum: -90,
    maximum: 90,
  })
  @IsNumber()
  @Min(-90)
  @Max(90)
  origin_lat: number;

  @ApiProperty({
    description: 'Origin longitude',
    example: 31.2357,
    minimum: -180,
    maximum: 180,
  })
  @IsNumber()
  @Min(-180)
  @Max(180)
  origin_lng: number;

  @ApiProperty({
    description: 'Destination latitude',
    example: 31.2001,
    minimum: -90,
    maximum: 90,
  })
  @IsNumber()
  @Min(-90)
  @Max(90)
  dest_lat: number;

  @ApiProperty({
    description: 'Destination longitude',
    example: 29.9187,
    minimum: -180,
    maximum: 180,
  })
  @IsNumber()
  @Min(-180)
  @Max(180)
  dest_lng: number;
}
