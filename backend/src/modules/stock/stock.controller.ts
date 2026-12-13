import {
  Body,
  Controller,
  Get,
  Post,
  Query,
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
  StockAdjustmentDto,
  StockMovementsQueryDto,
  StockPurchaseDto,
} from './dto/stock.dto.js';
import { StockService } from './stock.service.js';

@ApiTags('Stock')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('stock')
export class StockController {
  constructor(private readonly stockService: StockService) {}

  @Get('warehouses')
  @ApiOperation({ summary: 'Listar depósitos activos' })
  listWarehouses() {
    return this.stockService.listWarehouses();
  }

  @Get('alerts')
  @ApiOperation({ summary: 'Productos con stock actual <= stock mínimo' })
  getLowStockAlerts() {
    return this.stockService.getLowStockAlerts();
  }

  @Get('movements')
  @ApiOperation({ summary: 'Historial inmutable (kardex) de movimientos de stock' })
  getMovements(@Query() query: StockMovementsQueryDto) {
    return this.stockService.getMovements(query);
  }

  @Post('purchases')
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: 'Registrar ingreso de stock por compra (solo ADMIN)' })
  recordPurchase(
    @Body() dto: StockPurchaseDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.stockService.recordPurchase(dto, user.id);
  }

  @Post('adjustments')
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: 'Registrar ajuste manual de stock (solo ADMIN)' })
  recordAdjustment(
    @Body() dto: StockAdjustmentDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.stockService.recordAdjustment(dto, user.id);
  }
}
