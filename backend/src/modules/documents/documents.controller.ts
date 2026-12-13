import {
  Controller,
  Get,
  Param,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { DocumentsService } from './documents.service.js';
import { DocumentQueryDto } from './dto/document-query.dto.js';

@ApiTags('Documents')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('documents')
export class DocumentsController {
  constructor(private readonly documentsService: DocumentsService) {}

  @Get()
  @ApiOperation({ summary: 'Historial de comprobantes con filtros y paginación' })
  findAll(@Query() query: DocumentQueryDto) {
    return this.documentsService.findAll(query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Detalle completo de un comprobante' })
  findOne(@Param('id') id: string) {
    return this.documentsService.findOne(id);
  }

  @Get(':id/printable')
  @ApiOperation({
    summary:
      'Datos estructurados + QR data URL para vista previa e impresión en navegador',
  })
  getPrintable(@Param('id') id: string) {
    return this.documentsService.getPrintableData(id);
  }

  @Get(':id/pdf')
  @ApiOperation({
    summary: 'Descarga/visualización de comprobante en PDF A4 con CAE y QR oficial ARCA',
  })
  async getA4Pdf(@Param('id') id: string, @Res() res: Response) {
    const buffer = await this.documentsService.generateA4Pdf(id);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `inline; filename="comprobante-${id.slice(0, 8)}-A4.pdf"`,
    );
    res.send(buffer);
  }

  @Get(':id/ticket')
  @ApiOperation({
    summary:
      'Descarga/visualización de Ticket térmico PDF (58mm u 80mm) con CAE y QR oficial ARCA',
  })
  @ApiQuery({ name: 'width', required: false, enum: ['58', '80'] })
  async getTicketPdf(
    @Param('id') id: string,
    @Query('width') width: string | undefined,
    @Res() res: Response,
  ) {
    const widthMm: 58 | 80 = width === '58' ? 58 : 80;
    const buffer = await this.documentsService.generateThermalTicketPdf(
      id,
      widthMm,
    );
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `inline; filename="ticket-${id.slice(0, 8)}-${widthMm}mm.pdf"`,
    );
    res.send(buffer);
  }
}
