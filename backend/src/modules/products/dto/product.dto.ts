import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination-query.dto.js';

export class CreateProductDto {
  @ApiPropertyOptional({
    example: '0001',
    description: 'Código interno (si se omite, se genera automáticamente autoincremental)',
  })
  @IsOptional()
  @IsString()
  sku?: string;

  @ApiPropertyOptional({ example: '7791234567890' })
  @IsOptional()
  @IsString()
  barcode?: string;

  @ApiProperty({ example: 'Tornillo Autoperforante 8x1" (x unidad)' })
  @IsString()
  @IsNotEmpty()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ example: 'Tel' })
  @IsOptional()
  @IsString()
  brand?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @ApiProperty({ example: 150.5 })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 4 })
  @Min(0)
  costPrice: number;

  @ApiPropertyOptional({ example: 50, description: 'Margen porcentual sobre costo' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  marginPercent?: number;

  @ApiProperty({ example: 225.75 })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  salePrice: number;

  @ApiPropertyOptional({ example: 21, default: 21 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  ivaRate?: number;

  @ApiPropertyOptional({ example: 10, default: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  minStock?: number;

  @ApiPropertyOptional({
    example: 50,
    default: 0,
    description: 'Stock inicial en el depósito principal',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  initialStock?: number;

  @ApiPropertyOptional({ description: 'Proveedor principal opcional al crear' })
  @IsOptional()
  @IsUUID()
  supplierId?: string;

  @ApiPropertyOptional({ example: 'PROV-001', description: 'SKU del proveedor opcional' })
  @IsOptional()
  @IsString()
  supplierSku?: string;
}

export class UpdateProductDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  sku?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  barcode?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  brand?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  categoryId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  ivaRate?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  minStock?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateProductPriceDto {
  @ApiProperty({ example: 180 })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 4 })
  @Min(0)
  costPrice: number;

  @ApiPropertyOptional({ example: 45 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  marginPercent?: number;

  @ApiProperty({ example: 261 })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  salePrice: number;

  @ApiPropertyOptional({ example: 'Actualización lista proveedor marzo' })
  @IsOptional()
  @IsString()
  reason?: string;
}

export class LinkProductSupplierDto {
  @ApiProperty()
  @IsUUID()
  supplierId: string;

  @ApiPropertyOptional({ example: 'PROV-9912' })
  @IsOptional()
  @IsString()
  supplierSku?: string;

  @ApiProperty({ example: 145.5 })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 4 })
  @Min(0)
  costPrice: number;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  isPrimary?: boolean;
}

export class LinkProductEquivalentDto {
  @ApiProperty()
  @IsUUID()
  equivalentProductId: string;

  @ApiPropertyOptional({ example: 'Misma medida, marca alternativa' })
  @IsOptional()
  @IsString()
  notes?: string;
}

export class ProductQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ default: 25, minimum: 1, maximum: 500 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(500)
  override limit = 25;

  @ApiPropertyOptional({ description: 'Buscar por barcode, SKU, nombre o marca' })
  @IsOptional()
  @IsString()
  q?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @ApiPropertyOptional({ description: 'Filtrar productos asociados a un proveedor' })
  @IsOptional()
  @IsUUID()
  supplierId?: string;

  @ApiPropertyOptional({ description: 'Filtrar solo productos con stock <= minStock' })
  @IsOptional()
  @IsBoolean()
  lowStock?: boolean;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  onlyActive?: boolean;
}

export class ImportProductRowDto {
  @ApiPropertyOptional({ example: '0001' })
  @IsOptional()
  @IsString()
  sku?: string;

  @ApiPropertyOptional({ example: '7791234567890' })
  @IsOptional()
  @IsString()
  barcode?: string;

  @ApiProperty({ example: 'Cuaderno A4 Rayado 80 Hojas' })
  @IsString()
  @IsNotEmpty()
  name: string;

  @ApiPropertyOptional({ example: 'Rivadavia' })
  @IsOptional()
  @IsString()
  brand?: string;

  @ApiPropertyOptional({ example: 'Librería Escolar' })
  @IsOptional()
  @IsString()
  categoryName?: string;

  @ApiPropertyOptional({ example: 'Distribuidora Sur' })
  @IsOptional()
  @IsString()
  supplierName?: string;

  @ApiPropertyOptional({ example: 1500 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 4 })
  @Min(0)
  costPrice?: number;

  @ApiPropertyOptional({ example: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  marginPercent?: number;

  @ApiPropertyOptional({ example: 2250 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  salePrice?: number;

  @ApiPropertyOptional({ example: 21, default: 21 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  ivaRate?: number;

  @ApiPropertyOptional({ example: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  stock?: number;

  @ApiPropertyOptional({ example: 5 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  minStock?: number;
}

export class ImportProductsDto {
  @ApiPropertyOptional({
    enum: ['CREATE_AND_UPDATE', 'CREATE_ONLY', 'UPDATE_PRICES_ONLY'],
    default: 'CREATE_AND_UPDATE',
  })
  @IsOptional()
  @IsIn(['CREATE_AND_UPDATE', 'CREATE_ONLY', 'UPDATE_PRICES_ONLY'])
  mode?: 'CREATE_AND_UPDATE' | 'CREATE_ONLY' | 'UPDATE_PRICES_ONLY';

  @ApiProperty({ type: [ImportProductRowDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(2000)
  @ValidateNested({ each: true })
  @Type(() => ImportProductRowDto)
  items: ImportProductRowDto[];
}

export class BulkPriceUpdateDto {
  @ApiProperty({
    example: 15,
    description: 'Porcentaje de variación (+15 para aumentar 15%, -10 para bajar 10%)',
  })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(-90)
  @Max(500)
  percent: number;

  @ApiPropertyOptional({ description: 'Aplicar solo a una categoría' })
  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @ApiPropertyOptional({ description: 'Aplicar solo a un proveedor/distribuidor' })
  @IsOptional()
  @IsUUID()
  supplierId?: string;

  @ApiPropertyOptional({
    default: true,
    description: 'Si es true, actualiza costo y precio de venta en el mismo porcentaje',
  })
  @IsOptional()
  @IsBoolean()
  applyToCost?: boolean;

  @ApiPropertyOptional({
    enum: [0, 10, 50, 100],
    default: 0,
    description: 'Redondeo del precio de venta final (0 = sin redondeo especial)',
  })
  @IsOptional()
  @Type(() => Number)
  @IsIn([0, 10, 50, 100])
  roundTo?: 0 | 10 | 50 | 100;

  @ApiPropertyOptional({ example: 'Actualización de precios por lista de proveedor' })
  @IsOptional()
  @IsString()
  reason?: string;
}
