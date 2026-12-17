import { Injectable } from '@nestjs/common';
import { ArcaEnvironment, ArcaServiceName } from '@prisma/client';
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
import { WsaaService } from './services/wsaa.service.js';

@Injectable()
export class ArcaService {
  constructor(
    private readonly fiscalConfigService: FiscalConfigService,
    private readonly mockProvider: MockArcaProvider,
    private readonly soapProvider: SoapArcaProvider,
    private readonly qrService: ArcaQrService,
    private readonly wsaaService: WsaaService,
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

  async testConnection(profileId?: string) {
    const profile = profileId
      ? this.fiscalConfigService.toPublicConfig(
          await this.fiscalConfigService.findProfileRawById(profileId),
        )
      : await this.fiscalConfigService.getConfig();

    const provider =
      profile.arcaEnvironment === ArcaEnvironment.MOCK
        ? this.mockProvider
        : this.soapProvider;

    const health = await provider.checkHealth(profile.arcaEnvironment);

    let wsaaOk = profile.arcaEnvironment === ArcaEnvironment.MOCK;
    let wsaaExpiresAt: string | null = null;
    let wsaaMessage =
      profile.arcaEnvironment === ArcaEnvironment.MOCK
        ? 'No requiere WSAA en modo MOCK.'
        : 'Sin certificado cargado para autenticar WSAA.';

    if (
      profile.arcaEnvironment !== ArcaEnvironment.MOCK &&
      profile.hasCertificate
    ) {
      try {
        const ticket = await this.wsaaService.getAccessTicket(
          profile.arcaEnvironment,
          ArcaServiceName.WSFE,
          profile.id,
        );
        wsaaOk = true;
        wsaaExpiresAt = ticket.expirationTime.toISOString();
        wsaaMessage = `Ticket WSAA (wsfe) válido hasta ${ticket.expirationTime.toLocaleString('es-AR')}.`;
      } catch (error) {
        wsaaOk = false;
        wsaaMessage =
          error instanceof Error
            ? error.message
            : 'Error autenticando certificado contra WSAA.';
      }
    }

    return {
      profileId: profile.id,
      profileName: profile.name,
      cuit: profile.cuit,
      pointOfSale: profile.pointOfSale,
      environment: profile.arcaEnvironment,
      hasCertificate: profile.hasCertificate,
      certExpiresAt: profile.certExpiresAt,
      wsfeOk: health.connected,
      wsaaOk,
      wsaaExpiresAt,
      wsaaMessage,
      connected:
        profile.arcaEnvironment === ArcaEnvironment.MOCK
          ? health.connected
          : health.connected && wsaaOk,
      message: health.message,
      checkedAt: health.checkedAt,
    };
  }

  buildQrData(params: Parameters<ArcaQrService['buildQrData']>[0]) {
    return this.qrService.buildQrData(params);
  }
}
