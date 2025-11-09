import { ApiProperty } from '@nestjs/swagger';
import { IsNumber, IsOptional, Min, Max } from 'class-validator';

export class UpdateOrderDto {
  @ApiProperty({
    description: 'New origin latitude',
    example: 30.0444,
    required: false,
  })
  @IsOptional()
  @IsNumber()
  @Min(-90)
  @Max(90)
  origin_latitude?: number;

  @ApiProperty({
    description: 'New origin longitude',
    example: 31.2357,
    required: false,
  })
  @IsOptional()
  @IsNumber()
  @Min(-180)
  @Max(180)
  origin_longitude?: number;

  @ApiProperty({
    description: 'New destination latitude',
    example: 31.2001,
    required: false,
  })
  @IsOptional()
  @IsNumber()
  @Min(-90)
  @Max(90)
  destination_latitude?: number;

  @ApiProperty({
    description: 'New destination longitude',
    example: 29.9187,
    required: false,
  })
  @IsOptional()
  @IsNumber()
  @Min(-180)
  @Max(180)
  destination_longitude?: number;
}
