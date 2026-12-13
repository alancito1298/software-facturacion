"use client";

import { useState, type FormEvent } from "react";
import { X } from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api-client";
import type { Category, Product } from "@/types/api";

interface Props {
  product: Product | null;
  categories: Category[];
  onClose: () => void;
  onSaved: () => void;
}

export function ProductFormModal({
  product,
  categories,
  onClose,
  onSaved,
}: Props) {
  const isEditing = Boolean(product);
  const [sku, setSku] = useState(product?.sku ?? "");
  const [barcode, setBarcode] = useState(product?.barcode ?? "");
  const [name, setName] = useState(product?.name ?? "");
  const [brand, setBrand] = useState(product?.brand ?? "");
  const [categoryId, setCategoryId] = useState(product?.categoryId ?? "");
  const [costPrice, setCostPrice] = useState(
    product ? String(Number(product.costPrice)) : "0",
  );
  const [marginPercent, setMarginPercent] = useState(
    product ? String(Number(product.marginPercent)) : "40",
  );
  const [salePrice, setSalePrice] = useState(
    product ? String(Number(product.salePrice)) : "0",
  );
  const [ivaRate, setIvaRate] = useState(
    product ? String(Number(product.ivaRate)) : "21",
  );
  const [minStock, setMinStock] = useState(String(product?.minStock ?? 5));
  const [initialStock, setInitialStock] = useState("0");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const recalcSalePrice = (nextCost: string, nextMargin: string) => {
    const c = Number(nextCost);
    const m = Number(nextMargin);
    if (Number.isFinite(c) && Number.isFinite(m) && c >= 0) {
      setSalePrice((c * (1 + m / 100)).toFixed(2));
    }
  };

  const recalcMargin = (nextCost: string, nextSale: string) => {
    const c = Number(nextCost);
    const s = Number(nextSale);
    if (Number.isFinite(c) && Number.isFinite(s) && c > 0) {
      setMarginPercent((((s - c) / c) * 100).toFixed(2));
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      if (isEditing && product) {
        await apiFetch(`/products/${product.id}`, {
          method: "PATCH",
          body: JSON.stringify({
            sku,
            barcode: barcode.trim() || undefined,
            name,
            brand: brand.trim() || undefined,
            categoryId: categoryId || null,
            ivaRate: Number(ivaRate),
            minStock: Number(minStock),
          }),
        });
      } else {
        await apiFetch("/products", {
          method: "POST",
          body: JSON.stringify({
            sku,
            barcode: barcode.trim() || undefined,
            name,
            brand: brand.trim() || undefined,
            categoryId: categoryId || undefined,
            costPrice: Number(costPrice),
            marginPercent: Number(marginPercent),
            salePrice: Number(salePrice),
            ivaRate: Number(ivaRate),
            minStock: Number(minStock),
            initialStock: Number(initialStock),
          }),
        });
      }
      onSaved();
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "No se pudo guardar el producto",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-xl rounded-2xl border border-zinc-200 bg-white p-6 shadow-xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-semibold text-zinc-900">
            {isEditing ? "Editar producto" : "Nuevo producto"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-zinc-500 hover:bg-zinc-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700">
                SKU interno *
              </label>
              <input
                required
                value={sku}
                onChange={(e) => setSku(e.target.value)}
                placeholder="FER-0001"
                className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm font-mono uppercase"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700">
                Código de barras (escaneable)
              </label>
              <input
                value={barcode}
                onChange={(e) => setBarcode(e.target.value)}
                placeholder="7791234567890"
                className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm font-mono"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-700">
              Descripción del artículo *
            </label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder='Tornillo autoperforante 8x1" (x unidad)'
              className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700">
                Marca
              </label>
              <input
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                placeholder="Stanley, Bosch, Tel..."
                className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700">
                Rubro / Categoría
              </label>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm"
              >
                <option value="">Sin rubro</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {!isEditing && (
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-700">
                  Costo (ARS) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={costPrice}
                  onChange={(e) => {
                    setCostPrice(e.target.value);
                    recalcSalePrice(e.target.value, marginPercent);
                  }}
                  className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-700">
                  Margen %
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={marginPercent}
                  onChange={(e) => {
                    setMarginPercent(e.target.value);
                    recalcSalePrice(costPrice, e.target.value);
                  }}
                  className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-700">
                  Precio venta (ARS) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={salePrice}
                  onChange={(e) => {
                    setSalePrice(e.target.value);
                    recalcMargin(costPrice, e.target.value);
                  }}
                  className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm font-semibold"
                />
              </div>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700">
                Alícuota IVA %
              </label>
              <select
                value={ivaRate}
                onChange={(e) => setIvaRate(e.target.value)}
                className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm"
              >
                <option value="21">21%</option>
                <option value="10.5">10.5%</option>
                <option value="0">0% (Exento)</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700">
                Stock mínimo
              </label>
              <input
                type="number"
                min="0"
                required
                value={minStock}
                onChange={(e) => setMinStock(e.target.value)}
                className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
              />
            </div>
            {!isEditing && (
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-700">
                  Stock inicial (unid.)
                </label>
                <input
                  type="number"
                  min="0"
                  value={initialStock}
                  onChange={(e) => setInitialStock(e.target.value)}
                  className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                />
              </div>
            )}
          </div>

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-zinc-300 px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
            >
              {saving ? "Guardando..." : "Guardar"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
