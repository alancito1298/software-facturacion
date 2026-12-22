import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { createObserveModule } from '@nestjs/observe';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { TenantInterceptor } from './common/tenant/tenant.interceptor.js';
import { TenantModule } from './common/tenant/tenant.module.js';
import { ArcaModule } from './modules/arca/arca.module.js';
import { AuditModule } from './modules/audit/audit.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { BusinessesModule } from './modules/businesses/businesses.module.js';
import { CurrentAccountModule } from './modules/current-account/current-account.module.js';
import { CustomersModule } from './modules/customers/customers.module.js';
import { DailyReportsModule } from './modules/daily-reports/daily-reports.module.js';
import { DashboardModule } from './modules/dashboard/dashboard.module.js';
import { DocumentTemplatesModule } from './modules/document-templates/document-templates.module.js';
import { DocumentsModule } from './modules/documents/documents.module.js';
import { FiscalConfigModule } from './modules/fiscal-config/fiscal-config.module.js';
import { ProductsModule } from './modules/products/products.module.js';
import { SalesModule } from './modules/sales/sales.module.js';
import { StockModule } from './modules/stock/stock.module.js';
import { SuppliersModule } from './modules/suppliers/suppliers.module.js';
import { UsersModule } from './modules/users/users.module.js';
import { PrismaModule } from './prisma/prisma.module.js';

export const { ObserveModule, ObserveInstrument } = createObserveModule();

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ObserveModule.forRoot({
      appKey: process.env.OBSERVE_APP_KEY ?? 'YOUR_APP_KEY',
      appSecret: process.env.OBSERVE_APP_SECRET ?? 'YOUR_APP_SECRET',
      serviceId: 'backend',
    }),
    PrismaModule,
    TenantModule,
    AuditModule,
    AuthModule,
    BusinessesModule,
    UsersModule,
    FiscalConfigModule,
    ArcaModule,
    SuppliersModule,
    ProductsModule,
    StockModule,
    CustomersModule,
    CurrentAccountModule,
    SalesModule,
    DocumentTemplatesModule,
    DocumentsModule,
    DailyReportsModule,
    DashboardModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    {
      provide: APP_INTERCEPTOR,
      useClass: TenantInterceptor,
    },
  ],
})
export class AppModule {}
