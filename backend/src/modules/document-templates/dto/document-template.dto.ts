import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class UpdateDocumentTemplateDto {
  @ApiPropertyOptional({ example: 'FACTURA' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  customTitle?: string | null;

  @ApiPropertyOptional({ example: 'Ferretería Industrial y Hogar' })
  @IsOptional()
  @IsString()
  @MaxLength(160)
  headerSubtitle?: string | null;

  @ApiPropertyOptional({
    description: 'Logo en formato data URL (PNG/JPEG base64, máx ~1.5MB)',
  })
  @IsOptional()
  @IsString()
  @MaxLength(2_000_000)
  logoDataUrl?: string | null;

  @ApiPropertyOptional({ example: '11-4555-1234' })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  phone?: string | null;

  @ApiPropertyOptional({ example: 'ventas@miferreteria.com.ar' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  email?: string | null;

  @ApiPropertyOptional({ example: 'www.miferreteria.com.ar' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  website?: string | null;

  @ApiPropertyOptional({ example: '#18181b' })
  @IsOptional()
  @IsString()
  @Matches(/^#[0-9a-fA-F]{6}$/, {
    message: 'primaryColor debe ser un color hexadecimal válido (#RRGGBB).',
  })
  primaryColor?: string;

  @ApiPropertyOptional({ example: '#f59e0b' })
  @IsOptional()
  @IsString()
  @Matches(/^#[0-9a-fA-F]{6}$/, {
    message: 'accentColor debe ser un color hexadecimal válido (#RRGGBB).',
  })
  accentColor?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  showLogo?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  showTradeName?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  showSku?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  showUnitPrice?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  showIvaBreakdown?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  showPaymentMethods?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  showNotes?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  showCustomerAddress?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  showSignatureLine?: boolean;

  @ApiPropertyOptional({ example: 15, description: 'Validez en días (ideal para presupuestos)' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(365)
  validityDays?: number | null;

  @ApiPropertyOptional({ example: 'Documento no válido como factura.' })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  termsText?: string | null;

  @ApiPropertyOptional({ example: '¡Gracias por su compra! Alias: FERRETERIA.MP' })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  footerText?: string | null;

  @ApiPropertyOptional({ enum: ['A4', 'TICKET_80', 'TICKET_58'] })
  @IsOptional()
  @IsString()
  @IsIn(['A4', 'TICKET_80', 'TICKET_58'])
  defaultFormat?: 'A4' | 'TICKET_80' | 'TICKET_58';
}
