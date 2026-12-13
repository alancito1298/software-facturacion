import { ApiProperty } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import {
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  MinLength,
} from 'class-validator';

export class CreateUserDto {
  @ApiProperty({ example: 'caja1@ferreteria.local' })
  @IsEmail()
  email: string;

  @ApiProperty({ example: 'caja1' })
  @IsString()
  @IsNotEmpty()
  username: string;

  @ApiProperty({ example: 'Juan Pérez' })
  @IsString()
  @IsNotEmpty()
  fullName: string;

  @ApiProperty({ example: 'claveSegura123', minLength: 6 })
  @IsString()
  @MinLength(6)
  password: string;

  @ApiProperty({ enum: UserRole, default: UserRole.VENDEDOR })
  @IsOptional()
  @IsEnum(UserRole)
  role?: UserRole;
}
