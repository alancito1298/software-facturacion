import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ArcaEnvironment, EmitterIvaCondition } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  Max,
  Min,
} from 'class-validator';

export class CreateFiscalProfileDto {
  @ApiProperty({ example: 'Producción - Sucursal Centro' })
  @IsString()
  @IsNotEmpty({ message: 'El nombre del perfil es obligatorio.' })
  name: string;

  @ApiProperty({ example: '20111111112' })
  @Matches(/^\d{11}$/, { message: 'El CUIT debe tener 11 dígitos numéricos.' })
  cuit: string;

  @ApiProperty({ example: 'Ferretería Central S.R.L.' })
  @IsString()
  @IsNotEmpty({ message: 'La razón social es obligatoria.' })
  businessName: string;

  @ApiPropertyOptional({ example: 'Ferretería Central' })
  @IsOptional()
  @IsString()
  tradeName?: string;

  @ApiProperty({ enum: EmitterIvaCondition })
  @IsEnum(EmitterIvaCondition)
  ivaCondition: EmitterIvaCondition;

  @ApiPropertyOptional({ example: '901-123456-7' })
  @IsOptional()
  @IsString()
  grossIncomeNumber?: string;

  @ApiPropertyOptional({ example: '2020-03-01' })
  @IsOptional()
  @IsDateString()
  activityStartDate?: string;

  @ApiProperty({ example: 'Av. San Martín 1234, CABA' })
  @IsString()
  @IsNotEmpty({ message: 'El domicilio fiscal es obligatorio.' })
  fiscalAddress: string;

  @ApiProperty({ example: 1, minimum: 1, maximum: 99999 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(99999)
  pointOfSale: number;

  @ApiProperty({ enum: ArcaEnvironment })
  @IsEnum(ArcaEnvironment)
  arcaEnvironment: ArcaEnvironment;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  allowNegativeStock?: boolean;

  @ApiPropertyOptional({
    description: 'Si es true, activa inmediatamente este perfil como vigente',
    default: false,
  })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateFiscalConfigDto {
  @ApiPropertyOptional({ example: 'Homologación - PV 1' })
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional({ example: '20111111112' })
  @IsOptional()
  @Matches(/^\d{11}$/, { message: 'El CUIT debe tener 11 dígitos numéricos.' })
  cuit?: string;

  @ApiPropertyOptional({ example: 'Ferretería Central S.R.L.' })
  @IsOptional()
  @IsString()
  businessName?: string;

  @ApiPropertyOptional({ example: 'Ferretería Central' })
  @IsOptional()
  @IsString()
  tradeName?: string;

  @ApiPropertyOptional({ enum: EmitterIvaCondition })
  @IsOptional()
  @IsEnum(EmitterIvaCondition)
  ivaCondition?: EmitterIvaCondition;

  @ApiPropertyOptional({ example: '901-123456-7' })
  @IsOptional()
  @IsString()
  grossIncomeNumber?: string;

  @ApiPropertyOptional({ example: '2020-03-01' })
  @IsOptional()
  @IsDateString()
  activityStartDate?: string;

  @ApiPropertyOptional({ example: 'Av. San Martín 1234, CABA' })
  @IsOptional()
  @IsString()
  fiscalAddress?: string;

  @ApiPropertyOptional({ example: 1, minimum: 1, maximum: 99999 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(99999)
  pointOfSale?: number;

  @ApiPropertyOptional({ enum: ArcaEnvironment })
  @IsOptional()
  @IsEnum(ArcaEnvironment)
  arcaEnvironment?: ArcaEnvironment;

  @ApiPropertyOptional({
    description: 'Permite descontar stock por debajo de 0 con advertencia',
  })
  @IsOptional()
  @IsBoolean()
  allowNegativeStock?: boolean;

  @ApiPropertyOptional({
    description: 'Si es true, activa este perfil como vigente',
  })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UploadCertificatesDto {
  @ApiProperty({
    description: 'Contenido PEM del certificado X.509 (.crt / .pem)',
  })
  @IsString()
  @IsNotEmpty({ message: 'El certificado (.crt) es obligatorio.' })
  certPem: string;

  @ApiPropertyOptional({
    description:
      'Contenido PEM de la clave privada (.key). Opcional si ya generaste un CSR para este perfil.',
  })
  @IsOptional()
  @IsString()
  keyPem?: string;
}

export class GenerateCsrDto {
  @ApiPropertyOptional({
    description: 'Nombre común (CN) del certificado en AFIP/ARCA',
    example: 'ferreteria-pos-prod',
  })
  @IsOptional()
  @IsString()
  commonName?: string;

  @ApiPropertyOptional({
    description: 'Razón social (O). Por defecto usa la del perfil.',
  })
  @IsOptional()
  @IsString()
  organizationName?: string;
}
