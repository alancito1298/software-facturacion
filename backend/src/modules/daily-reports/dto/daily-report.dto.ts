import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { CashMovementType, PaymentMethod } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

export class UpdateDailyReportDto {
  @ApiPropertyOptional({ example: 50000, description: 'Fondo inicial de caja' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  openingBalance?: number;

  @ApiPropertyOptional({
    example: 142500,
    description: 'Efectivo físico contado en caja',
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  countedCash?: number | null;

  @ApiPropertyOptional({ example: 'Turno mañana y tarde sin novedades' })
  @IsOptional()
  @IsString()
  @MaxLength(1500)
  notes?: string | null;
}

export class CreateCashMovementDto {
  @ApiProperty({ enum: CashMovementType })
  @IsEnum(CashMovementType)
  type: CashMovementType;

  @ApiProperty({ example: 15000 })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  amount: number;

  @ApiPropertyOptional({ enum: PaymentMethod, default: PaymentMethod.EFECTIVO })
  @IsOptional()
  @IsEnum(PaymentMethod)
  method?: PaymentMethod;

  @ApiPropertyOptional({ example: 'Flete / Proveedor / Retiro' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  category?: string;

  @ApiProperty({ example: 'Pago flete entrega mercadería' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(250)
  description: string;
}

export class CloseDailyReportDto {
  @ApiPropertyOptional({ example: 142500 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  countedCash?: number;

  @ApiPropertyOptional({ example: 'Cierre conforme' })
  @IsOptional()
  @IsString()
  @MaxLength(1500)
  notes?: string | null;
}
