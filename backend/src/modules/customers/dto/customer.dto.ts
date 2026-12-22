import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { DocIdentityType, IvaCondition } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination-query.dto.js';

export class CreateCustomerDto {
  @ApiProperty({ example: 'Constructora del Sur S.R.L.' })
  @IsString()
  @IsNotEmpty()
  businessName: string;

  @ApiProperty({ enum: DocIdentityType, default: DocIdentityType.DNI })
  @IsEnum(DocIdentityType)
  docType: DocIdentityType;

  @ApiPropertyOptional({ example: '30712345678' })
  @IsOptional()
  @IsString()
  docNumber?: string;

  @ApiProperty({ enum: IvaCondition, default: IvaCondition.CONSUMIDOR_FINAL })
  @IsEnum(IvaCondition)
  ivaCondition: IvaCondition;

  @ApiPropertyOptional({ example: 'Av. Belgrano 890, CABA' })
  @IsOptional()
  @IsString()
  fiscalAddress?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiPropertyOptional({
    example: 250000,
    description: 'Límite de crédito en cuenta corriente (solo ADMIN)',
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  creditLimit?: number | null;
}

export class UpdateCustomerDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  businessName?: string;

  @ApiPropertyOptional({ enum: DocIdentityType })
  @IsOptional()
  @IsEnum(DocIdentityType)
  docType?: DocIdentityType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  docNumber?: string;

  @ApiPropertyOptional({ enum: IvaCondition })
  @IsOptional()
  @IsEnum(IvaCondition)
  ivaCondition?: IvaCondition;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  fiscalAddress?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  creditLimit?: number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class CustomerQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ description: 'Buscar por razón social, CUIT o DNI' })
  @IsOptional()
  @IsString()
  q?: string;

  @ApiPropertyOptional({ description: 'Filtrar solo clientes con deuda > 0' })
  @IsOptional()
  @IsBoolean()
  withDebt?: boolean;

  @ApiPropertyOptional({
    description: 'Ver clientes de todos los comercios (solo ADMIN)',
  })
  @IsOptional()
  @IsBoolean()
  allBusinesses?: boolean;
}
