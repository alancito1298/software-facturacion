import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../../common/decorators/current-user.decorator.js';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../common/guards/roles.guard.js';
import {
  CreateProductDto,
  LinkProductEquivalentDto,
  LinkProductSupplierDto,
  ProductQueryDto,
  UpdateProductDto,
  UpdateProductPriceDto,
} from './dto/product.dto.js';
import { ProductsService } from './products.service.js';

@ApiTags('Products')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('products')
export class ProductsController {
  constructor(private readonly productsService: ProductsService) {}

  @Get('categories')
  @ApiOperation({ summary: 'Listar rubros/categorías activas' })
  listCategories() {
    return this.productsService.listCategories();
  }

  @Post('categories')
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: 'Crear categoría de productos (solo ADMIN)' })
  createCategory(@Body('name') name: string) {
    return this.productsService.createCategory(name);
  }

  @Get()
  @ApiOperation({ summary: 'Listar y buscar productos con stock actual' })
  findAll(@Query() query: ProductQueryDto) {
    return this.productsService.findAll(query);
  }

  @Get('by-code/:code')
  @ApiOperation({
    summary: 'Búsqueda exacta por código de barras o SKU (optimizado POS)',
  })
  findByCode(@Param('code') code: string) {
    return this.productsService.findByCode(code);
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Detalle de producto con stock, proveedores, equivalencias e historial de precios',
  })
  findOne(@Param('id') id: string) {
    return this.productsService.findOne(id);
  }

  @Post()
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: 'Crear producto (solo ADMIN)' })
  create(
    @Body() dto: CreateProductDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.productsService.create(dto, user.id);
  }

  @Patch(':id')
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: 'Editar datos del producto (solo ADMIN)' })
  update(
    @Param('id') id: string,
    @Body() dto: UpdateProductDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.productsService.update(id, dto, user.id);
  }

  @Patch(':id/price')
  @Roles(UserRole.ADMIN)
  @ApiOperation({
    summary: 'Actualizar costo/margen/precio de venta registrando historial (solo ADMIN)',
  })
  updatePrice(
    @Param('id') id: string,
    @Body() dto: UpdateProductPriceDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.productsService.updatePrice(id, dto, user.id);
  }

  @Get(':id/price-history')
  @ApiOperation({ summary: 'Historial de cambios de precio del producto' })
  getPriceHistory(@Param('id') id: string) {
    return this.productsService.getPriceHistory(id);
  }

  @Post(':id/suppliers')
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: 'Asociar o actualizar proveedor del producto (solo ADMIN)' })
  linkSupplier(
    @Param('id') id: string,
    @Body() dto: LinkProductSupplierDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.productsService.linkSupplier(id, dto, user.id);
  }

  @Delete(':id/suppliers/:supplierId')
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: 'Desvincular proveedor del producto (solo ADMIN)' })
  unlinkSupplier(
    @Param('id') id: string,
    @Param('supplierId') supplierId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.productsService.unlinkSupplier(id, supplierId, user.id);
  }

  @Post(':id/equivalents')
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: 'Vincular producto equivalente/reemplazo (solo ADMIN)' })
  linkEquivalent(
    @Param('id') id: string,
    @Body() dto: LinkProductEquivalentDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.productsService.linkEquivalent(id, dto, user.id);
  }

  @Delete(':id/equivalents/:equivalentProductId')
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: 'Desvincular producto equivalente (solo ADMIN)' })
  unlinkEquivalent(
    @Param('id') id: string,
    @Param('equivalentProductId') equivalentProductId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.productsService.unlinkEquivalent(
      id,
      equivalentProductId,
      user.id,
    );
  }
}
