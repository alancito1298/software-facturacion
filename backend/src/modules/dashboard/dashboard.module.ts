import { Module } from '@nestjs/common';
import { FiscalConfigModule } from '../fiscal-config/fiscal-config.module.js';
import { StockModule } from '../stock/stock.module.js';
import { DashboardController } from './dashboard.controller.js';
import { DashboardService } from './dashboard.service.js';

@Module({
  imports: [StockModule, FiscalConfigModule],
  controllers: [DashboardController],
  providers: [DashboardService],
})
export class DashboardModule {}
