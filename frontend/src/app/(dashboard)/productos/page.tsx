"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowUpDown,
  Barcode,
  DollarSign,
  Link2,
  Pencil,
  Plus,
  Search,
} from "lucide-react";
import { ProductFormModal } from "@/components/products/ProductFormModal";
import { ProductRelationsModal } from "@/components/products/ProductRelationsModal";
import { QuickPriceModal } from "@/components/products/QuickPriceModal";
import { StockOperationModal } from "@/components/products/StockOperationModal";
import { useAuth } from "@/context/AuthContext";
import { useBarcodeScanner } from "@/hooks/useBarcodeScanner";
import { apiFetch } from "@/lib/api-client";
import { formatARS } from "@/lib/formatters";
import type { Category, PaginatedResponse, Product } from "@/types/api";

export default function ProductosPage() {
  const { isAdmin } = useAuth();
  const searchInputRef = useRef<HTMLInputElement>(null);

  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [query, setQuery] = useState("");
  const [onlyLowStock, setOnlyLowStock] = useState(
    () =>
      typeof window !== "undefined" &&
      new URLSearchParams(window.location.search).get("lowStock") === "1",
  );
  const [loading, setLoading] = useState(true);
  const [scanFeedback, setScanFeedback] = useState<string | null>(null);

  const [formProduct, setFormProduct] = useState<Product | null | undefined>(
    undefined,
  );
  const [priceProduct, setPriceProduct] = useState<Product | null>(null);
  const [stockProduct, setStockProduct] = useState<Product | null>(null);
  const [relationsProductId, setRelationsProductId] = useState<string | null>(
    null,
  );

  const loadProducts = useCallback(
    async (searchText: string, lowStock: boolean) => {
      setLoading(true);
      try {
        const params = new URLSearchParams({ limit: "50" });
        if (searchText.trim()) params.set("q", searchText.trim());
        if (lowStock) params.set("lowStock", "true");
        const res = await apiFetch<PaginatedResponse<Product>>(
          `/products?${params.toString()}`,
        );
        setProducts(res.data);
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    let active = true;
    apiFetch<Category[]>("/products/categories")
      .then((data) => {
        if (active) setCategories(data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadProducts(query, onlyLowStock);
    }, 200);
    return () => clearTimeout(timer);
  }, [query, onlyLowStock, loadProducts]);

  // Atajo F2 para enfocar buscador en mostrador
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F2") {
        e.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const handleBarcodeScan = useCallback((code: string) => {
    setQuery(code);
    setScanFeedback(`Código escaneado: ${code}`);
    setTimeout(() => setScanFeedback(null), 2500);
  }, []);

  useBarcodeScanner(
    handleBarcodeScan,
    formProduct === undefined &&
      !priceProduct &&
      !stockProduct &&
      !relationsProductId,
  );

  const refresh = () => {
    void loadProducts(query, onlyLowStock);
  };

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">
            Productos y Stock
          </h1>
          <p className="text-sm text-zinc-500">
            Buscá por código de barras (lector USB activo), SKU o descripción.
            Atajo <kbd className="rounded bg-zinc-200 px-1.5 py-0.5 text-xs">F2</kbd>.
          </p>
        </div>

        {isAdmin && (
          <button
            type="button"
            onClick={() => setFormProduct(null)}
            className="inline-flex items-center gap-2 rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800"
          >
            <Plus className="h-4 w-4" />
            Nuevo producto
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-zinc-200 bg-white p-3">
        <div className="relative flex-1 min-w-[260px]">
          <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-zinc-400" />
          <input
            ref={searchInputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Escanear código de barras o buscar por SKU / nombre / marca..."
            className="w-full rounded-lg border border-zinc-300 py-2 pr-9 pl-9 text-sm outline-none focus:border-zinc-900"
          />
          <Barcode className="pointer-events-none absolute top-2.5 right-3 h-4 w-4 text-zinc-400" />
        </div>

        <button
          type="button"
          onClick={() => setOnlyLowStock((prev) => !prev)}
          className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition ${
            onlyLowStock
              ? "border-amber-500 bg-amber-50 text-amber-800"
              : "border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-50"
          }`}
        >
          <AlertTriangle className="h-3.5 w-3.5" />
          Solo stock bajo
        </button>

        {scanFeedback && (
          <span className="rounded-lg bg-emerald-50 px-2.5 py-1.5 text-xs font-medium text-emerald-700">
            {scanFeedback}
          </span>
        )}
      </div>

      <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-zinc-200 bg-zinc-50 text-xs uppercase text-zinc-500">
              <tr>
                <th className="px-4 py-3">SKU / Barras</th>
                <th className="px-4 py-3">Producto</th>
                <th className="px-4 py-3 text-right">Costo</th>
                <th className="px-4 py-3 text-right">Precio Venta</th>
                <th className="px-4 py-3 text-right">Stock</th>
                <th className="px-4 py-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-zinc-500">
                    Cargando productos...
                  </td>
                </tr>
              ) : products.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-zinc-500">
                    No se encontraron artículos con los filtros actuales.
                  </td>
                </tr>
              ) : (
                products.map((product) => (
                  <tr key={product.id} className="hover:bg-zinc-50">
                    <td className="px-4 py-3 align-top">
                      <p className="font-mono text-xs font-semibold text-zinc-900">
                        {product.sku}
                      </p>
                      <p className="font-mono text-[11px] text-zinc-400">
                        {product.barcode ?? "Sin código"}
                      </p>
                    </td>
                    <td className="px-4 py-3 align-top">
                      <p className="font-medium text-zinc-900">{product.name}</p>
                      <p className="text-xs text-zinc-500">
                        {[product.brand, product.category?.name]
                          .filter(Boolean)
                          .join(" · ") || "Sin clasificar"}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-right text-xs text-zinc-600">
                      {formatARS(product.costPrice)}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-zinc-900">
                      {formatARS(product.salePrice)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          product.isLowStock
                            ? "bg-red-100 text-red-700"
                            : "bg-emerald-100 text-emerald-700"
                        }`}
                      >
                        {product.currentStock} u.
                      </span>
                      <p className="mt-0.5 text-[11px] text-zinc-400">
                        Mín: {product.minStock}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          title="Proveedores y equivalencias"
                          onClick={() => setRelationsProductId(product.id)}
                          className="rounded-lg p-1.5 text-zinc-600 hover:bg-zinc-100"
                        >
                          <Link2 className="h-4 w-4" />
                        </button>
                        {isAdmin && (
                          <>
                            <button
                              type="button"
                              title="Edición rápida de precio"
                              onClick={() => setPriceProduct(product)}
                              className="rounded-lg p-1.5 text-zinc-600 hover:bg-zinc-100"
                            >
                              <DollarSign className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              title="Ingreso compra / Ajuste de stock"
                              onClick={() => setStockProduct(product)}
                              className="rounded-lg p-1.5 text-zinc-600 hover:bg-zinc-100"
                            >
                              <ArrowUpDown className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              title="Editar producto"
                              onClick={() => setFormProduct(product)}
                              className="rounded-lg p-1.5 text-zinc-600 hover:bg-zinc-100"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {formProduct !== undefined && (
        <ProductFormModal
          product={formProduct}
          categories={categories}
          onClose={() => setFormProduct(undefined)}
          onSaved={() => {
            setFormProduct(undefined);
            refresh();
          }}
        />
      )}

      {priceProduct && (
        <QuickPriceModal
          product={priceProduct}
          onClose={() => setPriceProduct(null)}
          onSaved={() => {
            setPriceProduct(null);
            refresh();
          }}
        />
      )}

      {stockProduct && (
        <StockOperationModal
          product={stockProduct}
          onClose={() => setStockProduct(null)}
          onSaved={() => {
            setStockProduct(null);
            refresh();
          }}
        />
      )}

      {relationsProductId && (
        <ProductRelationsModal
          productId={relationsProductId}
          isAdmin={isAdmin}
          onClose={() => setRelationsProductId(null)}
          onChanged={refresh}
        />
      )}
    </div>
  );
}
