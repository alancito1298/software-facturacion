import { Controller, Get, Param, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { ArcaService } from './arca.service.js';

@ApiTags('ARCA')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('arca')
export class ArcaController {
  constructor(private readonly arcaService: ArcaService) {}

  @Get('status')
  @ApiOperation({ summary: 'Estado de conexión y ambiente ARCA activo' })
  getStatus() {
    return this.arcaService.getStatus();
  }

  @Get('padron/:cuit')
  @ApiOperation({
    summary: 'Consulta Padrón ARCA por CUIT para autocompletar clientes',
  })
  getTaxpayer(@Param('cuit') cuit: string) {
    return this.arcaService.getTaxpayerByCuit(cuit);
  }
}
