import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { StockMovementType } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Min,
} from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination-query.dto.js';

export class StockPurchaseDto {
  @ApiProperty()
  @IsUUID()
  productId: string;

  @ApiPropertyOptional({ description: 'Opcional; si se omite usa el depósito principal' })
  @IsOptional()
  @IsUUID()
  warehouseId?: string;

  @ApiProperty({ example: 25, minimum: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  quantity: number;

  @ApiPropertyOptional({ example: 140.5 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 4 })
  @Min(0)
  unitCost?: number;

  @ApiPropertyOptional({
    default: false,
    description: 'Si es true y se informa unitCost, actualiza el costo del producto',
  })
  @IsOptional()
  @IsBoolean()
  updateProductCost?: boolean;

  @ApiPropertyOptional({ example: 'Compra factura proveedor #0001-00004521' })
  @IsOptional()
  @IsString()
  reason?: string;
}

export class StockAdjustmentDto {
  @ApiProperty()
  @IsUUID()
  productId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  warehouseId?: string;

  @ApiProperty({
    enum: [StockMovementType.ADJUSTMENT_IN, StockMovementType.ADJUSTMENT_OUT],
  })
  @IsEnum([StockMovementType.ADJUSTMENT_IN, StockMovementType.ADJUSTMENT_OUT])
  type: 'ADJUSTMENT_IN' | 'ADJUSTMENT_OUT';

  @ApiProperty({ example: 5, minimum: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  quantity: number;

  @ApiProperty({ example: 'Diferencia de inventario físico mensual' })
  @IsString()
  @IsNotEmpty()
  reason: string;
}

export class StockMovementsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  productId?: string;

  @ApiPropertyOptional({ enum: StockMovementType })
  @IsOptional()
  @IsEnum(StockMovementType)
  type?: StockMovementType;
}
