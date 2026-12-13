import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MinLength } from 'class-validator';

export class LoginDto {
  @ApiProperty({ example: 'admin', description: 'Email o nombre de usuario' })
  @IsString()
  @IsNotEmpty()
  identifier: string;

  @ApiProperty({ example: 'admin1234' })
  @IsString()
  @MinLength(6)
  password: string;
}
