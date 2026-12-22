import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../../common/decorators/current-user.decorator.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { DailyReportsService } from './daily-reports.service.js';
import {
  CloseDailyReportDto,
  CreateCashMovementDto,
  UpdateDailyReportDto,
} from './dto/daily-report.dto.js';

@ApiTags('Daily Reports (Parte Diario)')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('daily-reports')
export class DailyReportsController {
  constructor(private readonly dailyReportsService: DailyReportsService) {}

  @Get()
  @ApiOperation({ summary: 'Historial de partes diarios guardados' })
  listHistory(@Query('limit') limit?: string) {
    return this.dailyReportsService.listHistory(limit ? Number(limit) : 31);
  }

  @Get('by-date/:date')
  @ApiOperation({
    summary:
      'Obtiene o crea y sincroniza automáticamente el parte diario de una fecha (YYYY-MM-DD o "today")',
  })
  getByDate(
    @Param('date') date: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.dailyReportsService.getOrSyncByDate(date, user.id);
  }

  @Patch(':date')
  @ApiOperation({
    summary: 'Actualizar fondo inicial, efectivo contado u observaciones del parte diario',
  })
  updateReport(
    @Param('date') date: string,
    @Body() dto: UpdateDailyReportDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.dailyReportsService.updateReport(date, dto, user.id);
  }

  @Post(':date/movements')
  @ApiOperation({ summary: 'Registrar ingreso o egreso manual de caja en el parte diario' })
  addMovement(
    @Param('date') date: string,
    @Body() dto: CreateCashMovementDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.dailyReportsService.addMovement(date, dto, user.id);
  }

  @Delete(':date/movements/:movementId')
  @ApiOperation({ summary: 'Eliminar un movimiento manual del parte diario abierto' })
  deleteMovement(
    @Param('date') date: string,
    @Param('movementId') movementId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.dailyReportsService.deleteMovement(date, movementId, user.id);
  }

  @Post(':date/close')
  @ApiOperation({ summary: 'Cerrar y guardar snapshot definitivo del parte diario' })
  closeReport(
    @Param('date') date: string,
    @Body() dto: CloseDailyReportDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.dailyReportsService.closeReport(date, dto, user.id);
  }

  @Post(':date/reopen')
  @ApiOperation({ summary: 'Reabrir un parte diario cerrado para corregir datos' })
  reopenReport(
    @Param('date') date: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.dailyReportsService.reopenReport(date, user.id);
  }
}
