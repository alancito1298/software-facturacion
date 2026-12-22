import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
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
import { BusinessesService } from './businesses.service.js';
import { CreateBusinessDto, UpdateBusinessDto } from './dto/business.dto.js';

@ApiTags('Businesses (Comercios)')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('businesses')
export class BusinessesController {
  constructor(private readonly businessesService: BusinessesService) {}

  @Get()
  @ApiOperation({
    summary: 'Listar comercios disponibles (todos para ADMIN, solo el asignado para VENDEDOR)',
  })
  findAll(@CurrentUser() user: AuthenticatedUser) {
    return this.businessesService.findAll(user);
  }

  @Get('monitor')
  @Roles(UserRole.ADMIN)
  @ApiOperation({
    summary: 'Dashboard global de monitoreo de todos los comercios/clientes (solo ADMIN)',
  })
  getMonitor() {
    return this.businessesService.getAdminMonitor();
  }

  @Post()
  @Roles(UserRole.ADMIN)
  @ApiOperation({
    summary: 'Crear un nuevo comercio aislado con depósito, consumidor final y plantillas (solo ADMIN)',
  })
  create(
    @Body() dto: CreateBusinessDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.businessesService.create(dto, user.id);
  }

  @Patch(':id')
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: 'Editar datos o estado de un comercio (solo ADMIN)' })
  update(
    @Param('id') id: string,
    @Body() dto: UpdateBusinessDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.businessesService.update(id, dto, user.id);
  }
}
