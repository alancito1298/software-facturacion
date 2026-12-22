import type { Product } from "@/types/api";

export function normalizeSearchText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

export interface ProductFilterOptions {
  query?: string;
  categoryId?: string;
  supplierId?: string;
  lowStockOnly?: boolean;
}

export function filterProductsLocally(
  products: Product[],
  options: ProductFilterOptions,
): Product[] {
  const { query = "", categoryId = "", supplierId = "", lowStockOnly = false } =
    options;

  const tokens = normalizeSearchText(query.trim())
    .split(/\s+/)
    .filter(Boolean);

  return products.filter((p) => {
    if (lowStockOnly && !p.isLowStock) return false;
    if (categoryId && p.categoryId !== categoryId) return false;
    if (
      supplierId &&
      !p.suppliers?.some((link) => link.supplierId === supplierId)
    ) {
      return false;
    }

    if (tokens.length === 0) return true;

    const haystack = normalizeSearchText(
      [
        p.name,
        p.sku,
        p.barcode ?? "",
        p.brand ?? "",
        p.description ?? "",
        p.category?.name ?? "",
      ].join(" "),
    );

    return tokens.every((token) => haystack.includes(token));
  });
}
