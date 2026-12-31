"use client";

import { useEffect, useState, type FormEvent } from "react";
import { X } from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api-client";
import { formatARS, formatDateTime } from "@/lib/formatters";
import type { Product, ProductPriceHistoryItem } from "@/types/api";

interface Props {
  product: Product;
  onClose: () => void;
  onSaved: () => void;
}

export function QuickPriceModal({ product, onClose, onSaved }: Props) {
  const [costPrice, setCostPrice] = useState(String(Number(product.costPrice)));
  const [marginPercent, setMarginPercent] = useState(
    String(Number(product.marginPercent)),
  );
  const [salePrice, setSalePrice] = useState(String(Number(product.salePrice)));
  const [reason, setReason] = useState("");
  const [history, setHistory] = useState<ProductPriceHistoryItem[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<ProductPriceHistoryItem[]>(`/products/${product.id}/price-history`)
      .then(setHistory)
      .catch(() => {});
  }, [product.id]);

  const recalcSale = (cStr: string, mStr: string) => {
    const c = Number(cStr);
    const m = Number(mStr);
    if (Number.isFinite(c) && Number.isFinite(m) && c >= 0) {
      setSalePrice((c * (1 + m / 100)).toFixed(2));
    }
  };

  const recalcMargin = (cStr: string, sStr: string) => {
    const c = Number(cStr);
    const s = Number(sStr);
    if (Number.isFinite(c) && Number.isFinite(s) && c > 0) {
      setMarginPercent((((s - c) / c) * 100).toFixed(2));
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await apiFetch(`/products/${product.id}/price`, {
        method: "PATCH",
        body: JSON.stringify({
          costPrice: Number(costPrice),
          marginPercent: Number(marginPercent),
          salePrice: Number(salePrice),
          reason: reason.trim() || undefined,
        }),
      });
      onSaved();
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "No se pudo actualizar el precio",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-3 sm:p-4">
      <div className="max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-2xl border border-zinc-200 bg-white p-4 shadow-xl sm:p-6">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-zinc-900">
              Actualizar precio
            </h2>
            <p className="text-xs text-zinc-500">
              {product.sku} · {product.name}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-zinc-500 hover:bg-zinc-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700">
                Costo (ARS)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={costPrice}
                onChange={(e) => {
                  setCostPrice(e.target.value);
                  recalcSale(e.target.value, marginPercent);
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
                  recalcSale(costPrice, e.target.value);
                }}
                className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700">
                Precio venta (ARS)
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

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-700">
              Motivo del cambio
            </label>
            <input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Ej: Aumento lista proveedor"
              className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
            />
          </div>

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2">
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
              {saving ? "Guardando..." : "Guardar precio"}
            </button>
          </div>
        </form>

        {history.length > 0 && (
          <div className="mt-5 border-t border-zinc-200 pt-4">
            <h3 className="mb-2 text-xs font-semibold uppercase text-zinc-500">
              Últimos cambios de precio
            </h3>
            <div className="max-h-40 space-y-2 overflow-y-auto text-xs">
              {history.slice(0, 6).map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between rounded-lg bg-zinc-50 px-3 py-2"
                >
                  <div>
                    <p className="font-medium text-zinc-800">
                      {formatARS(item.oldSalePrice)} →{" "}
                      <span className="text-zinc-950">
                        {formatARS(item.newSalePrice)}
                      </span>
                    </p>
                    <p className="text-zinc-500">
                      {item.reason ?? "Sin motivo"} · {item.user.fullName}
                    </p>
                  </div>
                  <span className="text-zinc-400">
                    {formatDateTime(item.createdAt)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
