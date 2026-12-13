import { Module } from '@nestjs/common';
import { CurrentAccountController } from './current-account.controller.js';
import { CurrentAccountService } from './current-account.service.js';

@Module({
  controllers: [CurrentAccountController],
  providers: [CurrentAccountService],
  exports: [CurrentAccountService],
})
export class CurrentAccountModule {}
