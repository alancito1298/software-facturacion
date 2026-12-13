import { Module } from '@nestjs/common';
import { ArcaModule } from '../arca/arca.module.js';
import { CurrentAccountModule } from '../current-account/current-account.module.js';
import { StockModule } from '../stock/stock.module.js';
import { SalesController } from './sales.controller.js';
import { SalesService } from './sales.service.js';

@Module({
  imports: [StockModule, CurrentAccountModule, ArcaModule],
  controllers: [SalesController],
  providers: [SalesService],
  exports: [SalesService],
})
export class SalesModule {}
