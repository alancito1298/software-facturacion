import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { PaymentMethod } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Min,
  ValidateNested,
} from 'class-validator';

export enum SaleDocumentMode {
  FACTURA_ARCA = 'FACTURA_ARCA',
  REMITO = 'REMITO',
  PRESUPUESTO = 'PRESUPUESTO',
}

export class SaleItemInputDto {
  @ApiProperty()
  @IsUUID()
  productId: string;

  @ApiProperty({ example: 2, minimum: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  quantity: number;

  @ApiPropertyOptional({
    description: 'Precio unitario override opcional; si se omite usa salePrice del producto',
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  unitPrice?: number;
}

export class SalePaymentInputDto {
  @ApiProperty({ enum: PaymentMethod })
  @IsEnum(PaymentMethod)
  method: PaymentMethod;

  @ApiProperty({ example: 12500 })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  amount: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  reference?: string;
}

export class CreateSaleDto {
  @ApiProperty({
    description: 'Clave idempotente generada por el POS para evitar duplicados',
    example: 'pos-1734045123456-abc123',
  })
  @IsString()
  @IsNotEmpty()
  idempotencyKey: string;

  @ApiProperty({ enum: SaleDocumentMode, default: SaleDocumentMode.FACTURA_ARCA })
  @IsEnum(SaleDocumentMode)
  documentMode: SaleDocumentMode;

  @ApiPropertyOptional({
    description: 'Si se omite, utiliza el cliente genérico Consumidor Final',
  })
  @IsOptional()
  @IsUUID()
  customerId?: string;

  @ApiProperty({ type: [SaleItemInputDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => SaleItemInputDto)
  items: SaleItemInputDto[];

  @ApiPropertyOptional({
    type: [SalePaymentInputDto],
    description: 'Obligatorio para Factura ARCA y Remito; opcional para Presupuesto',
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SalePaymentInputDto)
  payments?: SalePaymentInputDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;
}

export class ConvertBudgetDto {
  @ApiProperty({ example: 'conv-1734045999-xyz' })
  @IsString()
  @IsNotEmpty()
  idempotencyKey: string;

  @ApiProperty({ enum: [SaleDocumentMode.FACTURA_ARCA, SaleDocumentMode.REMITO] })
  @IsEnum([SaleDocumentMode.FACTURA_ARCA, SaleDocumentMode.REMITO])
  documentMode: SaleDocumentMode.FACTURA_ARCA | SaleDocumentMode.REMITO;

  @ApiProperty({ type: [SalePaymentInputDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => SalePaymentInputDto)
  payments: SalePaymentInputDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;
}

export class CreateCreditNoteDto {
  @ApiProperty({ example: 'nc-1734046000-123' })
  @IsString()
  @IsNotEmpty()
  idempotencyKey: string;

  @ApiPropertyOptional({
    default: true,
    description: 'Si es true, reingresa el stock de los ítems devueltos',
  })
  @IsOptional()
  @IsBoolean()
  restockItems?: boolean;

  @ApiPropertyOptional({
    default: true,
    description: 'Si el comprobante original usó cuenta corriente, acredita el saldo del cliente',
  })
  @IsOptional()
  @IsBoolean()
  creditCurrentAccount?: boolean;

  @ApiPropertyOptional({
    type: [SaleItemInputDto],
    description: 'Ítems parciales a devolver; si se omite, anula la totalidad del comprobante',
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SaleItemInputDto)
  items?: SaleItemInputDto[];

  @ApiPropertyOptional({ example: 'Devolución de mercadería por falla' })
  @IsOptional()
  @IsString()
  reason?: string;
}

export class CreateDebitNoteDto {
  @ApiProperty({ example: 'nd-1734046000-456' })
  @IsString()
  @IsNotEmpty()
  idempotencyKey: string;

  @ApiProperty({ example: 3500, description: 'Importe total de la Nota de Débito' })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  amount: number;

  @ApiProperty({ example: 'Interés por mora / diferencia de precio' })
  @IsString()
  @IsNotEmpty()
  concept: string;

  @ApiPropertyOptional({
    default: false,
    description: 'Si es true, debita el monto en la cuenta corriente del cliente',
  })
  @IsOptional()
  @IsBoolean()
  chargeCurrentAccount?: boolean;
}

export class SendToCurrentAccountDto {
  @ApiPropertyOptional({
    description:
      'Cliente nominado al que se le imputa la deuda (obligatorio si el comprobante se emitió a Consumidor Final)',
  })
  @IsOptional()
  @IsUUID()
  customerId?: string;

  @ApiPropertyOptional({
    example: 'Cliente retira y abona a fin de mes',
  })
  @IsOptional()
  @IsString()
  notes?: string;
}
