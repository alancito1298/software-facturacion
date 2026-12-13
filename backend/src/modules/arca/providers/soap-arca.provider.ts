import { Injectable } from '@nestjs/common';
import { ArcaEnvironment, ArcaServiceName } from '@prisma/client';
import type {
  ArcaAuthorizeInput,
  ArcaAuthorizeResult,
  ArcaHealthStatus,
  ArcaTaxpayerInfo,
  ArcaVoucherQueryResult,
  IArcaProvider,
} from '../interfaces/arca.interface.js';
import { PadronService } from '../services/padron.service.js';
import { WsaaService } from '../services/wsaa.service.js';
import { WsfeService } from '../services/wsfe.service.js';

@Injectable()
export class SoapArcaProvider implements IArcaProvider {
  constructor(
    private readonly wsaaService: WsaaService,
    private readonly wsfeService: WsfeService,
    private readonly padronService: PadronService,
  ) {}

  async getLastAuthorizedNumber(
    environment: ArcaEnvironment,
    pointOfSale: number,
    cbteTipo: number,
  ): Promise<number> {
    const realEnv = this.assertRealEnvironment(environment);
    const creds = await this.wsaaService.getAccessTicket(
      realEnv,
      ArcaServiceName.WSFE,
    );
    return this.wsfeService.getLastAuthorizedNumber(
      realEnv,
      creds,
      pointOfSale,
      cbteTipo,
    );
  }

  async authorizeVoucher(
    input: ArcaAuthorizeInput,
  ): Promise<ArcaAuthorizeResult> {
    const realEnv = this.assertRealEnvironment(input.environment);
    const creds = await this.wsaaService.getAccessTicket(
      realEnv,
      ArcaServiceName.WSFE,
    );
    return this.wsfeService.authorizeVoucher(realEnv, creds, input);
  }

  async queryVoucher(
    environment: ArcaEnvironment,
    pointOfSale: number,
    cbteTipo: number,
    cbteNro: number,
  ): Promise<ArcaVoucherQueryResult> {
    const realEnv = this.assertRealEnvironment(environment);
    const creds = await this.wsaaService.getAccessTicket(
      realEnv,
      ArcaServiceName.WSFE,
    );
    return this.wsfeService.queryVoucher(
      realEnv,
      creds,
      pointOfSale,
      cbteTipo,
      cbteNro,
    );
  }

  async getTaxpayerByCuit(
    environment: ArcaEnvironment,
    cuit: string,
  ): Promise<ArcaTaxpayerInfo> {
    const realEnv = this.assertRealEnvironment(environment);
    const creds = await this.wsaaService.getAccessTicket(
      realEnv,
      ArcaServiceName.WS_SR_PADRON_A5,
    );
    return this.padronService.getTaxpayerByCuit(realEnv, creds, cuit);
  }

  async checkHealth(environment: ArcaEnvironment): Promise<ArcaHealthStatus> {
    const realEnv = this.assertRealEnvironment(environment);
    try {
      const dummy = await this.wsfeService.checkDummy(realEnv);
      return {
        environment: realEnv,
        connected: dummy.ok,
        message: dummy.ok
          ? `Conectado a ARCA WSFEv1 (${realEnv}): App=${dummy.appServer}, DB=${dummy.dbServer}, Auth=${dummy.authServer}.`
          : `ARCA WSFEv1 reportó degradación: App=${dummy.appServer}, DB=${dummy.dbServer}, Auth=${dummy.authServer}.`,
        checkedAt: new Date().toISOString(),
      };
    } catch (error) {
      return {
        environment: realEnv,
        connected: false,
        message:
          error instanceof Error
            ? `Sin conexión a ARCA (${realEnv}): ${error.message}`
            : `Sin conexión a ARCA (${realEnv}).`,
        checkedAt: new Date().toISOString(),
      };
    }
  }

  private assertRealEnvironment(
    environment: ArcaEnvironment,
  ): Exclude<ArcaEnvironment, 'MOCK'> {
    if (environment === ArcaEnvironment.MOCK) {
      throw new Error('SoapArcaProvider solo opera en HOMOLOGACION o PRODUCCION.');
    }
    return environment;
  }
}
