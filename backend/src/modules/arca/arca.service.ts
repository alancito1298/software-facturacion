import { Injectable } from '@nestjs/common';
import { ArcaEnvironment } from '@prisma/client';
import { FiscalConfigService } from '../fiscal-config/fiscal-config.service.js';
import type {
  ArcaAuthorizeInput,
  ArcaAuthorizeResult,
  ArcaHealthStatus,
  ArcaTaxpayerInfo,
  ArcaVoucherQueryResult,
  IArcaProvider,
} from './interfaces/arca.interface.js';
import { MockArcaProvider } from './providers/mock-arca.provider.js';
import { SoapArcaProvider } from './providers/soap-arca.provider.js';
import { ArcaQrService } from './services/qr.service.js';

@Injectable()
export class ArcaService {
  constructor(
    private readonly fiscalConfigService: FiscalConfigService,
    private readonly mockProvider: MockArcaProvider,
    private readonly soapProvider: SoapArcaProvider,
    private readonly qrService: ArcaQrService,
  ) {}

  private async resolveProvider(): Promise<{
    provider: IArcaProvider;
    environment: ArcaEnvironment;
  }> {
    const config = await this.fiscalConfigService.getConfig();
    if (config.arcaEnvironment === ArcaEnvironment.MOCK) {
      return { provider: this.mockProvider, environment: ArcaEnvironment.MOCK };
    }

    return {
      provider: this.soapProvider,
      environment: config.arcaEnvironment,
    };
  }

  async getLastAuthorizedNumber(pointOfSale: number, cbteTipo: number) {
    const { provider, environment } = await this.resolveProvider();
    return provider.getLastAuthorizedNumber(environment, pointOfSale, cbteTipo);
  }

  async authorizeVoucher(
    input: Omit<ArcaAuthorizeInput, 'environment'>,
  ): Promise<ArcaAuthorizeResult> {
    const { provider, environment } = await this.resolveProvider();
    return provider.authorizeVoucher({ ...input, environment });
  }

  async queryVoucher(
    pointOfSale: number,
    cbteTipo: number,
    cbteNro: number,
  ): Promise<ArcaVoucherQueryResult> {
    const { provider, environment } = await this.resolveProvider();
    return provider.queryVoucher(environment, pointOfSale, cbteTipo, cbteNro);
  }

  async getTaxpayerByCuit(cuit: string): Promise<ArcaTaxpayerInfo> {
    const { provider, environment } = await this.resolveProvider();
    return provider.getTaxpayerByCuit(environment, cuit);
  }

  async getStatus(): Promise<
    ArcaHealthStatus & {
      pointOfSale: number;
      hasCertificate: boolean;
      certExpiresAt: Date | null;
    }
  > {
    const config = await this.fiscalConfigService.getConfig();
    const provider =
      config.arcaEnvironment === ArcaEnvironment.MOCK
        ? this.mockProvider
        : this.soapProvider;
    const health = await provider.checkHealth(config.arcaEnvironment);

    return {
      ...health,
      pointOfSale: config.pointOfSale,
      hasCertificate: config.hasCertificate,
      certExpiresAt: config.certExpiresAt,
    };
  }

  buildQrData(params: Parameters<ArcaQrService['buildQrData']>[0]) {
    return this.qrService.buildQrData(params);
  }
}
