import { Module } from '@nestjs/common';
import { FiscalConfigController } from './fiscal-config.controller.js';
import { FiscalConfigService } from './fiscal-config.service.js';

@Module({
  controllers: [FiscalConfigController],
  providers: [FiscalConfigService],
  exports: [FiscalConfigService],
})
export class FiscalConfigModule {}
