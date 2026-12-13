import { Body, Controller, Get, Post, Put, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../../common/decorators/current-user.decorator.js';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../common/guards/roles.guard.js';
import {
  UpdateFiscalConfigDto,
  UploadCertificatesDto,
} from './dto/fiscal-config.dto.js';
import { FiscalConfigService } from './fiscal-config.service.js';

@ApiTags('FiscalConfig')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('fiscal-config')
export class FiscalConfigController {
  constructor(private readonly fiscalConfigService: FiscalConfigService) {}

  @Get()
  @ApiOperation({ summary: 'Obtener configuración fiscal y estado ARCA' })
  getConfig() {
    return this.fiscalConfigService.getConfig();
  }

  @Put()
  @Roles(UserRole.ADMIN)
  @ApiOperation({
    summary: 'Actualizar configuración fiscal del comercio (solo ADMIN)',
  })
  updateConfig(
    @Body() dto: UpdateFiscalConfigDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.fiscalConfigService.updateConfig(dto, user.id);
  }

  @Post('certificates')
  @Roles(UserRole.ADMIN)
  @ApiOperation({
    summary: 'Cargar y validar certificados digitales ARCA (.crt y .key) (solo ADMIN)',
  })
  uploadCertificates(
    @Body() dto: UploadCertificatesDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.fiscalConfigService.uploadCertificates(dto, user.id);
  }
}
