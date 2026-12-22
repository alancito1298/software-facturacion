import { Global, Module } from '@nestjs/common';
import { TenantContextService } from './tenant-context.service.js';
import { TenantInterceptor } from './tenant.interceptor.js';

@Global()
@Module({
  providers: [TenantContextService, TenantInterceptor],
  exports: [TenantContextService, TenantInterceptor],
})
export class TenantModule {}
