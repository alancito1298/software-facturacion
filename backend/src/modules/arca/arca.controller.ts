import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../common/guards/roles.guard.js';
import { ArcaService } from './arca.service.js';

@ApiTags('ARCA')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('arca')
export class ArcaController {
  constructor(private readonly arcaService: ArcaService) {}

  @Get('status')
  @ApiOperation({ summary: 'Estado de conexión y ambiente ARCA activo' })
  getStatus() {
    return this.arcaService.getStatus();
  }

  @Post('test-connection')
  @Roles(UserRole.ADMIN)
  @ApiOperation({
    summary:
      'Probar conexión WSFEv1 y autenticación WSAA para un perfil AFIP específico o el activo',
  })
  testConnection(@Body() body?: { profileId?: string }) {
    return this.arcaService.testConnection(body?.profileId);
  }

  @Get('padron/:cuit')
  @ApiOperation({
    summary: 'Consulta Padrón ARCA por CUIT para autocompletar clientes',
  })
  getTaxpayer(@Param('cuit') cuit: string) {
    return this.arcaService.getTaxpayerByCuit(cuit);
  }
}
