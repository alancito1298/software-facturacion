import { describe, expect, it } from 'vitest';
import { DashboardService } from './dashboard.service.js';

describe('DashboardService cert expiry alerts', () => {
  const service = new DashboardService({} as never, {} as never, {} as never);
  const daysFromNow = (d: number) => new Date(Date.now() + d * 86_400_000);

  it('clasifica correctamente alertas de vencimiento 30/15/7 días y vencido', () => {
    expect(service.evaluateCertAlert(null).certAlertLevel).toBe('NONE');
    expect(service.evaluateCertAlert(daysFromNow(45)).certAlertLevel).toBe('NONE');
    expect(service.evaluateCertAlert(daysFromNow(25)).certAlertLevel).toBe('INFO_30D');
    expect(service.evaluateCertAlert(daysFromNow(12)).certAlertLevel).toBe('WARNING_15D');
    expect(service.evaluateCertAlert(daysFromNow(5)).certAlertLevel).toBe('CRITICAL_7D');
    expect(service.evaluateCertAlert(daysFromNow(-1)).certAlertLevel).toBe('EXPIRED');
  });
});
