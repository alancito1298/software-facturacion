import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../../common/decorators/current-user.decorator.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { DocumentTemplatesService } from './document-templates.service.js';
import { UpdateDocumentTemplateDto } from './dto/document-template.dto.js';

@ApiTags('Document Templates')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('document-templates')
export class DocumentTemplatesController {
  constructor(
    private readonly documentTemplatesService: DocumentTemplatesService,
  ) {}

  @Get()
  @ApiOperation({
    summary: 'Listar plantillas de personalización (FACTURA, REMITO, PRESUPUESTO)',
  })
  findAll() {
    return this.documentTemplatesService.findAll();
  }

  @Get(':kind')
  @ApiOperation({ summary: 'Obtener plantilla por tipo (FACTURA | REMITO | PRESUPUESTO)' })
  findOne(@Param('kind') rawKind: string) {
    const kind = this.documentTemplatesService.parseKind(rawKind);
    return this.documentTemplatesService.findByKind(kind);
  }

  @Put(':kind')
  @ApiOperation({ summary: 'Actualizar plantilla de comprobante' })
  update(
    @Param('kind') rawKind: string,
    @Body() dto: UpdateDocumentTemplateDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const kind = this.documentTemplatesService.parseKind(rawKind);
    return this.documentTemplatesService.update(kind, dto, user.id);
  }

  @Post(':kind/reset')
  @ApiOperation({ summary: 'Restaurar plantilla a valores de fábrica' })
  reset(
    @Param('kind') rawKind: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const kind = this.documentTemplatesService.parseKind(rawKind);
    return this.documentTemplatesService.reset(kind, user.id);
  }
}
