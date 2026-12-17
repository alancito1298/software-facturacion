import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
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
  CreateFiscalProfileDto,
  GenerateCsrDto,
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
  @ApiOperation({ summary: 'Obtener configuración fiscal activa y estado ARCA' })
  getConfig() {
    return this.fiscalConfigService.getConfig();
  }

  @Put()
  @Roles(UserRole.ADMIN)
  @ApiOperation({
    summary: 'Actualizar configuración fiscal activa del comercio (solo ADMIN)',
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
    summary:
      'Cargar y validar certificados digitales ARCA en el perfil activo (solo ADMIN)',
  })
  uploadCertificates(
    @Body() dto: UploadCertificatesDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.fiscalConfigService.uploadCertificates(dto, user.id);
  }

  @Get('profiles')
  @Roles(UserRole.ADMIN)
  @ApiOperation({
    summary: 'Listar todos los perfiles de configuración AFIP / ARCA',
  })
  listProfiles() {
    return this.fiscalConfigService.listProfiles();
  }

  @Post('profiles')
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: 'Crear un nuevo perfil AFIP / ARCA' })
  createProfile(
    @Body() dto: CreateFiscalProfileDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.fiscalConfigService.createProfile(dto, user.id);
  }

  @Put('profiles/:id')
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: 'Actualizar un perfil AFIP / ARCA específico' })
  updateProfile(
    @Param('id') id: string,
    @Body() dto: UpdateFiscalConfigDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.fiscalConfigService.updateProfile(id, dto, user.id);
  }

  @Post('profiles/:id/activate')
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: 'Activar un perfil AFIP / ARCA como vigente' })
  activateProfile(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.fiscalConfigService.activateProfile(id, user.id);
  }

  @Delete('profiles/:id')
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: 'Eliminar un perfil AFIP / ARCA inactivo' })
  deleteProfile(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.fiscalConfigService.deleteProfile(id, user.id);
  }

  @Post('profiles/:id/certificates')
  @Roles(UserRole.ADMIN)
  @ApiOperation({
    summary:
      'Cargar y validar certificado (.crt) y clave (.key) en Neon para un perfil específico',
  })
  uploadCertificatesForProfile(
    @Param('id') id: string,
    @Body() dto: UploadCertificatesDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.fiscalConfigService.uploadCertificatesForProfile(
      id,
      dto,
      user.id,
    );
  }

  @Post('profiles/:id/generate-csr')
  @Roles(UserRole.ADMIN)
  @ApiOperation({
    summary:
      'Generar clave privada RSA 2048 y archivo CSR listo para subir a AFIP/ARCA',
  })
  generateCsrForProfile(
    @Param('id') id: string,
    @Body() dto: GenerateCsrDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.fiscalConfigService.generateCsrForProfile(id, dto, user.id);
  }
}
