import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { PaymentMethod } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';

export class RecordCustomerPaymentDto {
  @ApiProperty({ example: 15000 })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  amount: number;

  @ApiProperty({
    enum: [
      PaymentMethod.EFECTIVO,
      PaymentMethod.TRANSFERENCIA,
      PaymentMethod.TARJETA_DEBITO,
      PaymentMethod.TARJETA_CREDITO,
    ],
  })
  @IsEnum([
    PaymentMethod.EFECTIVO,
    PaymentMethod.TRANSFERENCIA,
    PaymentMethod.TARJETA_DEBITO,
    PaymentMethod.TARJETA_CREDITO,
  ])
  method:
    | 'EFECTIVO'
    | 'TRANSFERENCIA'
    | 'TARJETA_DEBITO'
    | 'TARJETA_CREDITO';

  @ApiPropertyOptional({ example: 'Transferencia Banco Nación #8812' })
  @IsOptional()
  @IsString()
  reference?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;
}
