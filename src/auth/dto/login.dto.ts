import { ApiProperty } from '@nestjs/swagger';
import { IsString, IsIn } from 'class-validator';

export class LoginDto {
  @ApiProperty({
    description: 'User name',
    example: 'JohnDoe',
  })
  @IsString()
  name: string;

  @ApiProperty({
    description: 'User type',
    enum: ['admin', 'enduser', 'drone'],
    example: 'enduser',
  })
  @IsIn(['admin', 'enduser', 'drone'])
  type: 'admin' | 'enduser' | 'drone';
}
