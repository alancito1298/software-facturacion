import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../../common/decorators/current-user.decorator.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { CurrentAccountService } from './current-account.service.js';
import { RecordCustomerPaymentDto } from './dto/current-account.dto.js';

@ApiTags('CurrentAccount')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('customers/:customerId')
export class CurrentAccountController {
  constructor(private readonly currentAccountService: CurrentAccountService) {}

  @Get('account')
  @ApiOperation({ summary: 'Extracto y saldo actual de cuenta corriente del cliente' })
  getStatement(@Param('customerId') customerId: string) {
    return this.currentAccountService.getAccountStatement(customerId);
  }

  @Post('payments')
  @ApiOperation({ summary: 'Registrar pago parcial o total en cuenta corriente (recibo)' })
  recordPayment(
    @Param('customerId') customerId: string,
    @Body() dto: RecordCustomerPaymentDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.currentAccountService.recordPayment(customerId, dto, user.id);
  }
}
