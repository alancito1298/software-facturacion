import { Body, Controller, Param, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../../common/decorators/current-user.decorator.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import {
  ConvertBudgetDto,
  CreateCreditNoteDto,
  CreateDebitNoteDto,
  CreateSaleDto,
  SendToCurrentAccountDto,
} from './dto/sale.dto.js';
import { SalesService } from './sales.service.js';

@ApiTags('Sales & POS')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller()
export class SalesController {
  constructor(private readonly salesService: SalesService) {}

  @Post('sales')
  @ApiOperation({
    summary: 'Emitir Factura ARCA, Remito o Presupuesto desde el POS',
  })
  createSale(
    @Body() dto: CreateSaleDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.salesService.createSale(dto, user.id);
  }

  @Post('sales/from-budget/:budgetId')
  @ApiOperation({
    summary: 'Convertir un Presupuesto en Factura ARCA o Remito',
  })
  convertBudget(
    @Param('budgetId') budgetId: string,
    @Body() dto: ConvertBudgetDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.salesService.convertBudget(budgetId, dto, user.id);
  }

  @Post('documents/:id/credit-note')
  @ApiOperation({
    summary: 'Emitir Nota de Crédito (ARCA o interna) vinculada al comprobante',
  })
  createCreditNote(
    @Param('id') id: string,
    @Body() dto: CreateCreditNoteDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.salesService.createCreditNote(id, dto, user.id);
  }

  @Post('documents/:id/debit-note')
  @ApiOperation({
    summary: 'Emitir Nota de Débito (ARCA o interna) vinculada al comprobante',
  })
  createDebitNote(
    @Param('id') id: string,
    @Body() dto: CreateDebitNoteDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.salesService.createDebitNote(id, dto, user.id);
  }

  @Post('documents/:id/retry-arca')
  @ApiOperation({
    summary: 'Reintento idempotente de autorización ARCA para comprobantes pendientes',
  })
  retryArca(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.salesService.authorizeDocumentWithArca(id, user.id);
  }

  @Post('documents/:id/send-to-current-account')
  @ApiOperation({
    summary:
      'Enviar un comprobante emitido a Cuenta Corriente si el cliente no abonó en el momento',
  })
  sendToCurrentAccount(
    @Param('id') id: string,
    @Body() dto: SendToCurrentAccountDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.salesService.sendDocumentToCurrentAccount(id, dto, user.id);
  }
}
