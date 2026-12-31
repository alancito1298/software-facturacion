"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Trash2, X } from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api-client";
import { formatARS } from "@/lib/formatters";
import type { PaginatedResponse, Product, Supplier } from "@/types/api";

interface Props {
  productId: string;
  isAdmin: boolean;
  onClose: () => void;
  onChanged: () => void;
}

export function ProductRelationsModal({
  productId,
  isAdmin,
  onClose,
  onChanged,
}: Props) {
  const [product, setProduct] = useState<Product | null>(null);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [allProducts, setAllProducts] = useState<Product[]>([]);
  const [tab, setTab] = useState<"suppliers" | "equivalents">("suppliers");

  const [supplierId, setSupplierId] = useState("");
  const [supplierSku, setSupplierSku] = useState("");
  const [supplierCost, setSupplierCost] = useState("");
  const [isPrimary, setIsPrimary] = useState(false);

  const [equivalentId, setEquivalentId] = useState("");
  const [equivalentNotes, setEquivalentNotes] = useState("");
  const [error, setError] = useState<string | null>(null);

  const loadDetail = useCallback(async () => {
    const [detail, supList, prodList] = await Promise.all([
      apiFetch<Product>(`/products/${productId}`),
      apiFetch<Supplier[]>("/suppliers"),
      apiFetch<PaginatedResponse<Product>>("/products?limit=100"),
    ]);
    setProduct(detail);
    setSuppliers(supList);
    setAllProducts(prodList.data.filter((p) => p.id !== productId));
  }, [productId]);

  useEffect(() => {
    let active = true;
    Promise.all([
      apiFetch<Product>(`/products/${productId}`),
      apiFetch<Supplier[]>("/suppliers"),
      apiFetch<PaginatedResponse<Product>>("/products?limit=100"),
    ])
      .then(([detail, supList, prodList]) => {
        if (!active) return;
        setProduct(detail);
        setSuppliers(supList);
        setAllProducts(prodList.data.filter((p) => p.id !== productId));
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [productId]);

  const handleLinkSupplier = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch(`/products/${productId}/suppliers`, {
        method: "POST",
        body: JSON.stringify({
          supplierId,
          supplierSku: supplierSku.trim() || undefined,
          costPrice: Number(supplierCost),
          isPrimary,
        }),
      });
      setSupplierId("");
      setSupplierSku("");
      setSupplierCost("");
      setIsPrimary(false);
      await loadDetail();
      onChanged();
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Error vinculando proveedor",
      );
    }
  };

  const handleUnlinkSupplier = async (supId: string) => {
    await apiFetch(`/products/${productId}/suppliers/${supId}`, {
      method: "DELETE",
    });
    await loadDetail();
    onChanged();
  };

  const handleLinkEquivalent = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch(`/products/${productId}/equivalents`, {
        method: "POST",
        body: JSON.stringify({
          equivalentProductId: equivalentId,
          notes: equivalentNotes.trim() || undefined,
        }),
      });
      setEquivalentId("");
      setEquivalentNotes("");
      await loadDetail();
      onChanged();
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Error vinculando equivalente",
      );
    }
  };

  const handleUnlinkEquivalent = async (eqId: string) => {
    await apiFetch(`/products/${productId}/equivalents/${eqId}`, {
      method: "DELETE",
    });
    await loadDetail();
    onChanged();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-3 sm:p-4">
      <div className="max-h-[92dvh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-zinc-200 bg-white p-4 shadow-xl sm:p-6">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-zinc-900">
              Proveedores y Equivalencias
            </h2>
            {product && (
              <p className="text-xs text-zinc-500">
                {product.sku} · {product.name}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-zinc-500 hover:bg-zinc-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mb-4 flex flex-wrap gap-2 border-b border-zinc-200 pb-2">
          <button
            type="button"
            onClick={() => setTab("suppliers")}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
              tab === "suppliers"
                ? "bg-zinc-900 text-white"
                : "text-zinc-600 hover:bg-zinc-100"
            }`}
          >
            Proveedores ({product?.suppliers?.length ?? 0})
          </button>
          <button
            type="button"
            onClick={() => setTab("equivalents")}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
              tab === "equivalents"
                ? "bg-zinc-900 text-white"
                : "text-zinc-600 hover:bg-zinc-100"
            }`}
          >
            Equivalencias / Reemplazos ({product?.equivalents?.length ?? 0})
          </button>
        </div>

        {error && (
          <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
            {error}
          </div>
        )}

        {tab === "suppliers" && (
          <div className="space-y-4">
            {isAdmin && (
              <form
                onSubmit={handleLinkSupplier}
                className="grid gap-2 rounded-xl bg-zinc-50 p-3 sm:grid-cols-4"
              >
                <select
                  required
                  value={supplierId}
                  onChange={(e) => setSupplierId(e.target.value)}
                  className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs sm:col-span-2"
                >
                  <option value="">Seleccionar proveedor...</option>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
                <input
                  value={supplierSku}
                  onChange={(e) => setSupplierSku(e.target.value)}
                  placeholder="Cód. proveedor"
                  className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs"
                />
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={supplierCost}
                  onChange={(e) => setSupplierCost(e.target.value)}
                  placeholder="Costo ARS"
                  className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs"
                />
                <label className="flex items-center gap-1.5 text-xs text-zinc-600 sm:col-span-2">
                  <input
                    type="checkbox"
                    checked={isPrimary}
                    onChange={(e) => setIsPrimary(e.target.checked)}
                  />
                  Proveedor principal
                </label>
                <button
                  type="submit"
                  className="rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-800 sm:col-span-2"
                >
                  Asociar proveedor
                </button>
              </form>
            )}

            <div className="divide-y divide-zinc-100 rounded-xl border border-zinc-200">
              {!product?.suppliers?.length ? (
                <p className="p-4 text-center text-xs text-zinc-500">
                  Sin proveedores asociados.
                </p>
              ) : (
                product.suppliers.map((link) => (
                  <div
                    key={link.id}
                    className="flex items-center justify-between px-4 py-3 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-zinc-900">
                        {link.supplier.name}{" "}
                        {link.isPrimary && (
                          <span className="ml-1 rounded bg-zinc-900 px-1.5 py-0.5 text-[10px] text-white">
                            Principal
                          </span>
                        )}
                      </p>
                      <p className="text-zinc-500">
                        Cód. proveedor: {link.supplierSku ?? "—"} · Costo:{" "}
                        <strong>{formatARS(link.costPrice)}</strong>
                      </p>
                    </div>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => void handleUnlinkSupplier(link.supplierId)}
                        className="rounded p-1.5 text-zinc-400 hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {tab === "equivalents" && (
          <div className="space-y-4">
            {isAdmin && (
              <form
                onSubmit={handleLinkEquivalent}
                className="grid gap-2 rounded-xl bg-zinc-50 p-3 sm:grid-cols-3"
              >
                <select
                  required
                  value={equivalentId}
                  onChange={(e) => setEquivalentId(e.target.value)}
                  className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs sm:col-span-2"
                >
                  <option value="">Seleccionar artículo equivalente...</option>
                  {allProducts.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.sku} — {p.name}
                    </option>
                  ))}
                </select>
                <input
                  value={equivalentNotes}
                  onChange={(e) => setEquivalentNotes(e.target.value)}
                  placeholder="Nota (opcional)"
                  className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-800 sm:col-span-3"
                >
                  Vincular equivalente
                </button>
              </form>
            )}

            <div className="divide-y divide-zinc-100 rounded-xl border border-zinc-200">
              {!product?.equivalents?.length ? (
                <p className="p-4 text-center text-xs text-zinc-500">
                  Sin productos equivalentes cargados.
                </p>
              ) : (
                product.equivalents.map((eq) => (
                  <div
                    key={eq.id}
                    className="flex items-center justify-between px-4 py-3 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-zinc-900">
                        <span className="font-mono text-zinc-500">{eq.sku}</span>{" "}
                        · {eq.name}
                      </p>
                      <p className="text-zinc-500">
                        Precio: {formatARS(eq.salePrice)} · Stock:{" "}
                        <strong>{eq.currentStock}</strong>
                        {eq.notes ? ` · ${eq.notes}` : ""}
                      </p>
                    </div>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => void handleUnlinkEquivalent(eq.id)}
                        className="rounded p-1.5 text-zinc-400 hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
