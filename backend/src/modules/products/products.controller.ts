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
  BulkPriceUpdateDto,
  CreateProductDto,
  ImportProductsDto,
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
  @ApiOperation({ summary: 'Crear categoría de productos' })
  createCategory(@Body('name') name: string) {
    return this.productsService.createCategory(name);
  }

  @Get()
  @ApiOperation({ summary: 'Listar y buscar productos con stock actual' })
  findAll(@Query() query: ProductQueryDto) {
    return this.productsService.findAll(query);
  }

  @Get('next-sku')
  @ApiOperation({
    summary: 'Obtener el próximo código interno (SKU) autoincremental del comercio activo',
  })
  getNextSku() {
    return this.productsService.getNextSku();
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

  @Post('import')
  @ApiOperation({
    summary: 'Importar o actualizar productos masivamente desde Excel / CSV',
  })
  importProducts(
    @Body() dto: ImportProductsDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.productsService.importProducts(dto, user.id);
  }

  @Post('bulk-price-update')
  @ApiOperation({
    summary: 'Actualizar precios masivamente por porcentaje (por catálogo, categoría o proveedor)',
  })
  bulkPriceUpdate(
    @Body() dto: BulkPriceUpdateDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.productsService.bulkPriceUpdate(dto, user.id);
  }

  @Post()
  @ApiOperation({ summary: 'Crear producto' })
  create(
    @Body() dto: CreateProductDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.productsService.create(dto, user.id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Editar datos del producto' })
  update(
    @Param('id') id: string,
    @Body() dto: UpdateProductDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.productsService.update(id, dto, user.id);
  }

  @Patch(':id/price')
  @ApiOperation({
    summary: 'Actualizar costo/margen/precio de venta registrando historial',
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
  @ApiOperation({ summary: 'Asociar o actualizar proveedor del producto' })
  linkSupplier(
    @Param('id') id: string,
    @Body() dto: LinkProductSupplierDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.productsService.linkSupplier(id, dto, user.id);
  }

  @Delete(':id/suppliers/:supplierId')
  @ApiOperation({ summary: 'Desvincular proveedor del producto' })
  unlinkSupplier(
    @Param('id') id: string,
    @Param('supplierId') supplierId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.productsService.unlinkSupplier(id, supplierId, user.id);
  }

  @Post(':id/equivalents')
  @ApiOperation({ summary: 'Vincular producto equivalente/reemplazo' })
  linkEquivalent(
    @Param('id') id: string,
    @Body() dto: LinkProductEquivalentDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.productsService.linkEquivalent(id, dto, user.id);
  }

  @Delete(':id/equivalents/:equivalentProductId')
  @ApiOperation({ summary: 'Desvincular producto equivalente' })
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
