import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ArcaEnvironment, EmitterIvaCondition } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEmail,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class RegisterDto {
  // 1. Datos de la cuenta
  @ApiProperty({ example: 'Nombre y Apellido' })
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  fullName!: string;

  @ApiProperty({ example: 'mi_comercio' })
  @IsString()
  @MinLength(3)
  @MaxLength(40)
  @Matches(/^[a-zA-Z0-9._-]+$/, {
    message:
      'El usuario solo puede contener letras, números, punto, guión y guión bajo.',
  })
  username!: string;

  @ApiProperty({ example: 'correo@ejemplo.com' })
  @IsEmail({}, { message: 'Ingresá un email válido.' })
  @MaxLength(160)
  email!: string;

  @ApiProperty({ example: 'claveSegura123' })
  @IsString()
  @MinLength(6, {
    message: 'La contraseña debe tener al menos 6 caracteres.',
  })
  @MaxLength(100)
  password!: string;

  // 2. Datos del comercio y perfil fiscal ARCA
  @ApiProperty({ example: 'Mi Comercio S.R.L.' })
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  businessName!: string;

  @ApiPropertyOptional({ example: 'Mi Comercio' })
  @IsOptional()
  @IsString()
  @MaxLength(160)
  tradeName?: string;

  @ApiProperty({ example: '20-00000000-0' })
  @IsString()
  @MinLength(11)
  @MaxLength(15)
  cuit!: string;

  @ApiProperty({ enum: EmitterIvaCondition, example: EmitterIvaCondition.MONOTRIBUTISTA })
  @IsEnum(EmitterIvaCondition)
  ivaCondition!: EmitterIvaCondition;

  @ApiProperty({ example: 'Calle 123, Localidad, Provincia' })
  @IsString()
  @MinLength(3)
  @MaxLength(200)
  fiscalAddress!: string;

  @ApiPropertyOptional({ example: 1, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(99999)
  pointOfSale?: number;

  @ApiPropertyOptional({ example: '901-123456-7' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  grossIncomeNumber?: string;

  @ApiPropertyOptional({ example: '2024-01-15' })
  @IsOptional()
  @IsDateString()
  activityStartDate?: string;

  @ApiPropertyOptional({ example: '11-5555-1234' })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  phone?: string;

  @ApiPropertyOptional({ example: '@micomercio' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  website?: string;

  // 3. Preferencias operativas y diseño de comprobantes
  @ApiPropertyOptional({ enum: ArcaEnvironment, default: ArcaEnvironment.MOCK })
  @IsOptional()
  @IsEnum(ArcaEnvironment)
  arcaEnvironment?: ArcaEnvironment;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  allowNegativeStock?: boolean;

  @ApiPropertyOptional({ enum: ['A4', 'TICKET_80', 'TICKET_58'], default: 'TICKET_80' })
  @IsOptional()
  @IsIn(['A4', 'TICKET_80', 'TICKET_58'])
  defaultFormat?: 'A4' | 'TICKET_80' | 'TICKET_58';

  @ApiPropertyOptional({ example: '#18181b' })
  @IsOptional()
  @IsString()
  @Matches(/^#[0-9a-fA-F]{6}$/, {
    message: 'El color principal debe estar en formato hexadecimal (#RRGGBB).',
  })
  primaryColor?: string;

  @ApiPropertyOptional({ example: '#f59e0b' })
  @IsOptional()
  @IsString()
  @Matches(/^#[0-9a-fA-F]{6}$/, {
    message: 'El color de acento debe estar en formato hexadecimal (#RRGGBB).',
  })
  accentColor?: string;

  @ApiPropertyOptional({ example: '¡Gracias por su compra!' })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  footerText?: string;

  @ApiPropertyOptional({ description: 'Logo en base64 (data:image/...)' })
  @IsOptional()
  @IsString()
  @MaxLength(3_000_000)
  logoDataUrl?: string;

  @ApiPropertyOptional({ type: [String], example: ['Herramientas', 'Bulonería'] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(25)
  @IsString({ each: true })
  initialCategories?: string[];
}
