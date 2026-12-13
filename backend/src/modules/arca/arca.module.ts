import { Module } from '@nestjs/common';
import { FiscalConfigModule } from '../fiscal-config/fiscal-config.module.js';
import { ArcaController } from './arca.controller.js';
import { ArcaService } from './arca.service.js';
import { MockArcaProvider } from './providers/mock-arca.provider.js';
import { SoapArcaProvider } from './providers/soap-arca.provider.js';
import { PadronService } from './services/padron.service.js';
import { ArcaQrService } from './services/qr.service.js';
import { WsaaService } from './services/wsaa.service.js';
import { WsfeService } from './services/wsfe.service.js';

@Module({
  imports: [FiscalConfigModule],
  controllers: [ArcaController],
  providers: [
    ArcaService,
    MockArcaProvider,
    SoapArcaProvider,
    WsaaService,
    WsfeService,
    PadronService,
    ArcaQrService,
  ],
  exports: [ArcaService],
})
export class ArcaModule {}
