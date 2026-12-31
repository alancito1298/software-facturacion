"use client";

import { useEffect, useState, type FormEvent } from "react";
import { X } from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api-client";
import { formatDateTime } from "@/lib/formatters";
import type { PaginatedResponse, Product, StockMovement } from "@/types/api";

interface Props {
  product: Product;
  onClose: () => void;
  onSaved: () => void;
}

export function StockOperationModal({ product, onClose, onSaved }: Props) {
  const [mode, setMode] = useState<"PURCHASE" | "ADJUSTMENT_IN" | "ADJUSTMENT_OUT">(
    "PURCHASE",
  );
  const [quantity, setQuantity] = useState("1");
  const [unitCost, setUnitCost] = useState(String(Number(product.costPrice)));
  const [updateProductCost, setUpdateProductCost] = useState(false);
  const [reason, setReason] = useState("");
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<PaginatedResponse<StockMovement>>(
      `/stock/movements?productId=${product.id}&limit=8`,
    )
      .then((res) => setMovements(res.data))
      .catch(() => {});
  }, [product.id]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      if (mode === "PURCHASE") {
        await apiFetch("/stock/purchases", {
          method: "POST",
          body: JSON.stringify({
            productId: product.id,
            quantity: Number(quantity),
            unitCost: Number(unitCost),
            updateProductCost,
            reason: reason.trim() || undefined,
          }),
        });
      } else {
        await apiFetch("/stock/adjustments", {
          method: "POST",
          body: JSON.stringify({
            productId: product.id,
            type: mode,
            quantity: Number(quantity),
            reason: reason.trim(),
          }),
        });
      }
      onSaved();
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "No se pudo registrar el movimiento",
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
              Movimiento de stock
            </h2>
            <p className="text-xs text-zinc-500">
              {product.sku} · {product.name} (Stock actual:{" "}
              <strong>{product.currentStock}</strong>)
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
          <div className="grid grid-cols-1 gap-2 min-[360px]:grid-cols-3">
            {(
              [
                ["PURCHASE", "Ingreso compra"],
                ["ADJUSTMENT_IN", "Ajuste (+)"],
                ["ADJUSTMENT_OUT", "Ajuste (-)"],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                onClick={() => setMode(value)}
                className={`rounded-lg border px-2 py-2 text-xs font-medium transition ${
                  mode === value
                    ? "border-zinc-900 bg-zinc-900 text-white"
                    : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700">
                Cantidad (unidades) *
              </label>
              <input
                type="number"
                min="1"
                required
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
              />
            </div>

            {mode === "PURCHASE" && (
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-700">
                  Costo unitario (ARS)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={unitCost}
                  onChange={(e) => setUnitCost(e.target.value)}
                  className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                />
              </div>
            )}
          </div>

          {mode === "PURCHASE" && (
            <label className="flex items-center gap-2 text-xs text-zinc-700">
              <input
                type="checkbox"
                checked={updateProductCost}
                onChange={(e) => setUpdateProductCost(e.target.checked)}
                className="rounded border-zinc-300"
              />
              Actualizar el costo actual del producto con este valor
            </label>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-700">
              Motivo / Referencia {mode !== "PURCHASE" ? "*" : ""}
            </label>
            <input
              required={mode !== "PURCHASE"}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={
                mode === "PURCHASE"
                  ? "Ej: Factura proveedor #0001-00012345"
                  : "Ej: Diferencia inventario físico / rotura"
              }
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
              {saving ? "Registrando..." : "Confirmar movimiento"}
            </button>
          </div>
        </form>

        {movements.length > 0 && (
          <div className="mt-5 border-t border-zinc-200 pt-4">
            <h3 className="mb-2 text-xs font-semibold uppercase text-zinc-500">
              Kardex reciente
            </h3>
            <div className="max-h-40 space-y-2 overflow-y-auto text-xs">
              {movements.map((mov) => (
                <div
                  key={mov.id}
                  className="flex items-center justify-between rounded-lg bg-zinc-50 px-3 py-2"
                >
                  <div>
                    <span
                      className={`font-semibold ${
                        mov.quantityDelta >= 0
                          ? "text-emerald-700"
                          : "text-red-700"
                      }`}
                    >
                      {mov.quantityDelta > 0
                        ? `+${mov.quantityDelta}`
                        : mov.quantityDelta}
                    </span>{" "}
                    <span className="text-zinc-600">
                      (Saldo: {mov.balanceAfter})
                    </span>
                    <p className="text-zinc-500">
                      {mov.reason ?? mov.type} · {mov.user.username}
                    </p>
                  </div>
                  <span className="text-zinc-400">
                    {formatDateTime(mov.createdAt)}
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
