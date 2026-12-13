import { ApiPropertyOptional } from '@nestjs/swagger';
import { ArcaEnvironment, EmitterIvaCondition } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Min,
} from 'class-validator';

export class UpdateFiscalConfigDto {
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

  @ApiPropertyOptional({ example: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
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
}

export class UploadCertificatesDto {
  @ApiPropertyOptional({
    description: 'Contenido PEM del certificado X.509 (.crt / .pem)',
  })
  @IsString()
  certPem: string;

  @ApiPropertyOptional({
    description: 'Contenido PEM de la clave privada (.key)',
  })
  @IsString()
  keyPem: string;
}
