"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Plus, X } from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api-client";
import type { Category, Product, Supplier } from "@/types/api";

interface Props {
  product: Product | null;
  categories: Category[];
  suppliers?: Supplier[];
  onCategoryCreated?: (category: Category) => void;
  onSupplierCreated?: (supplier: Supplier) => void;
  onClose: () => void;
  onSaved: () => void;
}

export function ProductFormModal({
  product,
  categories,
  suppliers = [],
  onCategoryCreated,
  onSupplierCreated,
  onClose,
  onSaved,
}: Props) {
  const isEditing = Boolean(product);
  const [sku, setSku] = useState(product?.sku ?? "");
  const [loadingNextSku, setLoadingNextSku] = useState(!isEditing);

  useEffect(() => {
    if (isEditing) return;
    let active = true;
    apiFetch<{ nextSku: string }>("/products/next-sku")
      .then((res) => {
        if (active) {
          setSku((current) => (current.trim() ? current : res.nextSku));
        }
      })
      .catch(() => {
        // Si falla la consulta, el backend igual lo genera automáticamente al guardar
      })
      .finally(() => {
        if (active) setLoadingNextSku(false);
      });
    return () => {
      active = false;
    };
  }, [isEditing]);
  const [barcode, setBarcode] = useState(product?.barcode ?? "");
  const [name, setName] = useState(product?.name ?? "");
  const [brand, setBrand] = useState(product?.brand ?? "");
  const [categoryId, setCategoryId] = useState(product?.categoryId ?? "");
  const [supplierId, setSupplierId] = useState("");
  const [supplierSku, setSupplierSku] = useState("");
  const [addingCategory, setAddingCategory] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [creatingCategory, setCreatingCategory] = useState(false);
  const [addingSupplier, setAddingSupplier] = useState(false);
  const [newSupplierName, setNewSupplierName] = useState("");
  const [creatingSupplier, setCreatingSupplier] = useState(false);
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

  const handleCreateCategory = async () => {
    const trimmed = newCategoryName.trim();
    if (!trimmed) return;
    setCreatingCategory(true);
    setError(null);
    try {
      const created = await apiFetch<Category>("/products/categories", {
        method: "POST",
        body: JSON.stringify({ name: trimmed }),
      });
      onCategoryCreated?.(created);
      setCategoryId(created.id);
      setNewCategoryName("");
      setAddingCategory(false);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "No se pudo crear la categoría",
      );
    } finally {
      setCreatingCategory(false);
    }
  };

  const handleCreateSupplier = async () => {
    const trimmed = newSupplierName.trim();
    if (!trimmed) return;
    setCreatingSupplier(true);
    setError(null);
    try {
      const created = await apiFetch<Supplier>("/suppliers", {
        method: "POST",
        body: JSON.stringify({ name: trimmed }),
      });
      onSupplierCreated?.(created);
      setSupplierId(created.id);
      setNewSupplierName("");
      setAddingSupplier(false);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "No se pudo crear el distribuidor",
      );
    } finally {
      setCreatingSupplier(false);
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

        const nextCost = Number(costPrice);
        const nextSale = Number(salePrice);
        const nextMargin = Number(marginPercent);
        if (
          Math.abs(nextCost - Number(product.costPrice)) > 0.0001 ||
          Math.abs(nextSale - Number(product.salePrice)) > 0.001
        ) {
          await apiFetch(`/products/${product.id}/price`, {
            method: "PATCH",
            body: JSON.stringify({
              costPrice: nextCost,
              marginPercent: nextMargin,
              salePrice: nextSale,
              reason: "Edición desde Productos y Stock",
            }),
          });
        }
      } else {
        await apiFetch("/products", {
          method: "POST",
          body: JSON.stringify({
            sku: sku.trim() || undefined,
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
            supplierId: supplierId || undefined,
            supplierSku: supplierSku.trim() || undefined,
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-3 sm:p-4">
      <div className="max-h-[92dvh] w-full max-w-xl overflow-y-auto rounded-2xl border border-zinc-200 bg-white p-4 shadow-xl sm:p-6">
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
                {isEditing
                  ? "Código interno (SKU) *"
                  : "Código interno (automático)"}
              </label>
              <input
                required={isEditing}
                value={sku}
                onChange={(e) => setSku(e.target.value)}
                placeholder={loadingNextSku ? "Calculando..." : "0001 (automático)"}
                className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm font-mono uppercase"
              />
              {!isEditing && (
                <p className="mt-1 text-[11px] text-zinc-500">
                  Se asigna autoincremental por comercio (podés cambiarlo si querés).
                </p>
              )}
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
              <div className="mb-1 flex items-center justify-between">
                <label className="block text-xs font-medium text-zinc-700">
                  Rubro / Categoría
                </label>
                <button
                  type="button"
                  onClick={() => setAddingCategory((prev) => !prev)}
                  className="inline-flex items-center gap-0.5 text-[11px] font-medium text-zinc-600 hover:text-zinc-900"
                >
                  <Plus className="h-3 w-3" />
                  Nueva
                </button>
              </div>
              {addingCategory ? (
                <div className="flex gap-1.5">
                  <input
                    value={newCategoryName}
                    onChange={(e) => setNewCategoryName(e.target.value)}
                    placeholder="Nombre del rubro..."
                    className="w-full rounded-lg border border-zinc-300 px-2.5 py-2 text-sm text-zinc-900"
                  />
                  <button
                    type="button"
                    disabled={creatingCategory || !newCategoryName.trim()}
                    onClick={() => void handleCreateCategory()}
                    className="shrink-0 rounded-lg bg-zinc-900 px-3 py-2 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
                  >
                    {creatingCategory ? "..." : "Crear"}
                  </button>
                </div>
              ) : (
                <select
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900"
                >
                  <option value="">Sin rubro</option>
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          {!isEditing && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="block text-xs font-medium text-zinc-700">
                    Distribuidor / Proveedor (opcional)
                  </label>
                  <button
                    type="button"
                    onClick={() => setAddingSupplier((prev) => !prev)}
                    className="inline-flex items-center gap-0.5 text-[11px] font-medium text-zinc-600 hover:text-zinc-900"
                  >
                    <Plus className="h-3 w-3" />
                    Nuevo
                  </button>
                </div>
                {addingSupplier ? (
                  <div className="flex gap-1.5">
                    <input
                      value={newSupplierName}
                      onChange={(e) => setNewSupplierName(e.target.value)}
                      placeholder="Nombre del distribuidor..."
                      className="w-full rounded-lg border border-zinc-300 px-2.5 py-2 text-sm text-zinc-900"
                    />
                    <button
                      type="button"
                      disabled={creatingSupplier || !newSupplierName.trim()}
                      onClick={() => void handleCreateSupplier()}
                      className="shrink-0 rounded-lg bg-zinc-900 px-3 py-2 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
                    >
                      {creatingSupplier ? "..." : "Crear"}
                    </button>
                  </div>
                ) : (
                  <select
                    value={supplierId}
                    onChange={(e) => setSupplierId(e.target.value)}
                    className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900"
                  >
                    <option value="">Sin distribuidor</option>
                    {suppliers.map((sup) => (
                      <option key={sup.id} value={sup.id}>
                        {sup.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-700">
                  Código del distribuidor (opcional)
                </label>
                <input
                  value={supplierSku}
                  onChange={(e) => setSupplierSku(e.target.value)}
                  disabled={!supplierId}
                  placeholder="Ej: PROV-1024"
                  className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm font-mono text-zinc-900 disabled:bg-zinc-50 disabled:text-zinc-400"
                />
              </div>
            </div>
          )}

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
