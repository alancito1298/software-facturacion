"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Barcode,
  CheckCircle2,
  Minus,
  Plus,
  Search,
  ShoppingCart,
  Trash2,
} from "lucide-react";
import { DocumentPrintModal } from "@/components/pos/DocumentPrintModal";
import { useBarcodeScanner } from "@/hooks/useBarcodeScanner";
import { apiFetch, ApiError } from "@/lib/api-client";
import { formatARS, formatCuit } from "@/lib/formatters";
import type {
  Customer,
  DocumentRecord,
  PaginatedResponse,
  PaymentMethod,
  Product,
} from "@/types/api";

interface CartLine {
  product: Product;
  quantity: number;
  unitPrice: number;
}

interface PaymentLine {
  id: string;
  method: PaymentMethod;
  amount: string;
  reference: string;
}

type SaleMode = "FACTURA_ARCA" | "REMITO" | "PRESUPUESTO";

export default function PosPage() {
  const searchRef = useRef<HTMLInputElement>(null);

  const [searchText, setSearchText] = useState("");
  const [searchResults, setSearchResults] = useState<Product[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>("");
  const [documentMode, setDocumentMode] = useState<SaleMode>("FACTURA_ARCA");
  const [singleMethod, setSingleMethod] = useState<PaymentMethod>("EFECTIVO");
  const [singleRef, setSingleRef] = useState("");
  const [splitPayments, setSplitPayments] = useState<PaymentLine[] | null>(
    null,
  );
  const [notes, setNotes] = useState("");

  const [cart, setCart] = useState<CartLine[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "error" | "info";
    text: string;
  } | null>(null);
  const [emittedDoc, setEmittedDoc] = useState<DocumentRecord | null>(null);

  useEffect(() => {
    apiFetch<PaginatedResponse<Customer>>("/customers?limit=100")
      .then((res) => {
        setCustomers(res.data);
        const generic = res.data.find((c) => c.isGenericFinal) ?? res.data[0];
        if (generic) setSelectedCustomerId(generic.id);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const q = searchText.trim();
    if (!q) return;
    let active = true;
    const timer = setTimeout(() => {
      apiFetch<PaginatedResponse<Product>>(
        `/products?q=${encodeURIComponent(q)}&limit=8`,
      )
        .then((res) => {
          if (active) setSearchResults(res.data);
        })
        .catch(() => {});
    }, 150);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [searchText]);

  const visibleSearchResults = searchText.trim() ? searchResults : [];

  const addProductToCart = useCallback((product: Product) => {
    setCart((prev) => {
      const idx = prev.findIndex((line) => line.product.id === product.id);
      if (idx >= 0) {
        return prev.map((line, i) =>
          i === idx ? { ...line, quantity: line.quantity + 1 } : line,
        );
      }
      return [
        ...prev,
        { product, quantity: 1, unitPrice: Number(product.salePrice) },
      ];
    });
    setSearchText("");
    setSearchResults([]);
    setFeedback(null);
  }, []);

  const lookupAndAddByCode = useCallback(
    async (code: string) => {
      try {
        const product = await apiFetch<Product>(
          `/products/by-code/${encodeURIComponent(code.trim())}`,
        );
        addProductToCart(product);
        setFeedback({
          type: "info",
          text: `Agregado: ${product.name}`,
        });
      } catch {
        setFeedback({
          type: "error",
          text: `No se encontró ningún producto con el código "${code}".`,
        });
      }
    },
    [addProductToCart],
  );

  useBarcodeScanner(lookupAndAddByCode, !emittedDoc);

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.id === selectedCustomerId) ?? null,
    [customers, selectedCustomerId],
  );

  const cartTotal = useMemo(
    () =>
      cart.reduce((sum, line) => sum + line.quantity * line.unitPrice, 0),
    [cart],
  );

  const splitSum = useMemo(() => {
    if (!splitPayments) return cartTotal;
    return splitPayments.reduce((s, p) => s + (Number(p.amount) || 0), 0);
  }, [splitPayments, cartTotal]);

  const splitRemaining = Number((cartTotal - splitSum).toFixed(2));

  const enableSplitPayments = () => {
    const half = Number((cartTotal / 2).toFixed(2));
    const rest = Number((cartTotal - half).toFixed(2));
    setSplitPayments([
      {
        id: "p-1",
        method: singleMethod,
        amount: cartTotal > 0 ? String(half) : "",
        reference: singleRef,
      },
      {
        id: "p-2",
        method: singleMethod === "EFECTIVO" ? "TRANSFERENCIA" : "EFECTIVO",
        amount: cartTotal > 0 ? String(rest) : "",
        reference: "",
      },
    ]);
  };

  const handleEmitSale = useCallback(async () => {
    if (cart.length === 0) {
      setFeedback({
        type: "error",
        text: "Agregá al menos un producto al carrito.",
      });
      return;
    }

    const paymentsPayload =
      documentMode === "PRESUPUESTO"
        ? []
        : splitPayments
          ? splitPayments
              .filter((p) => Number(p.amount) > 0)
              .map((p) => ({
                method: p.method,
                amount: Number(Number(p.amount).toFixed(2)),
                reference: p.reference.trim() || undefined,
              }))
          : [
              {
                method: singleMethod,
                amount: Number(cartTotal.toFixed(2)),
                reference: singleRef.trim() || undefined,
              },
            ];

    if (
      documentMode !== "PRESUPUESTO" &&
      paymentsPayload.some((p) => p.method === "CUENTA_CORRIENTE") &&
      selectedCustomer?.isGenericFinal
    ) {
      setFeedback({
        type: "error",
        text: "Para cobrar en Cuenta Corriente debés seleccionar un cliente nominado.",
      });
      return;
    }

    if (
      documentMode !== "PRESUPUESTO" &&
      splitPayments &&
      Math.abs(splitRemaining) > 0.05
    ) {
      setFeedback({
        type: "error",
        text: `Los pagos combinados no coinciden con el total (diferencia: ${formatARS(splitRemaining)}).`,
      });
      return;
    }

    setSubmitting(true);
    setFeedback(null);

    try {
      const idempotencyKey = `pos-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const doc = await apiFetch<DocumentRecord>("/sales", {
        method: "POST",
        body: JSON.stringify({
          idempotencyKey,
          documentMode,
          customerId: selectedCustomerId || undefined,
          items: cart.map((line) => ({
            productId: line.product.id,
            quantity: line.quantity,
            unitPrice: line.unitPrice,
          })),
          payments: paymentsPayload,
          notes: notes.trim() || undefined,
        }),
      });

      setEmittedDoc(doc);
      setCart([]);
      setSingleRef("");
      setSplitPayments(null);
      setNotes("");
    } catch (err) {
      setFeedback({
        type: "error",
        text:
          err instanceof ApiError
            ? err.message
            : "Error al emitir el comprobante.",
      });
    } finally {
      setSubmitting(false);
    }
  }, [
    cart,
    cartTotal,
    documentMode,
    notes,
    selectedCustomer,
    selectedCustomerId,
    singleMethod,
    singleRef,
    splitPayments,
    splitRemaining,
  ]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F2") {
        e.preventDefault();
        searchRef.current?.focus();
        searchRef.current?.select();
      } else if (e.key === "F8" && !submitting && cart.length > 0) {
        e.preventDefault();
        void handleEmitSale();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [cart.length, handleEmitSale, submitting]);

  const handleSearchEnter = async () => {
    const q = searchText.trim();
    if (!q) return;
    if (visibleSearchResults.length === 1) {
      addProductToCart(visibleSearchResults[0]);
      return;
    }
    await lookupAndAddByCode(q);
  };

  return (
    <div className="mx-auto grid max-w-7xl gap-5 lg:grid-cols-3">
      {/* Columna izquierda: Escaneo + Carrito */}
      <div className="space-y-4 lg:col-span-2">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">
              Punto de Venta (POS)
            </h1>
            <p className="text-xs text-zinc-500">
              Lector USB activo ·{" "}
              <kbd className="rounded bg-zinc-200 px-1 py-0.5">F2</kbd> Buscar ·{" "}
              <kbd className="rounded bg-zinc-200 px-1 py-0.5">F8</kbd> Emitir
            </p>
          </div>
        </div>

        <div className="relative rounded-xl border border-zinc-200 bg-white p-3">
          <div className="relative">
            <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-zinc-400" />
            <input
              ref={searchRef}
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void handleSearchEnter();
                }
              }}
              placeholder="Escanear código de barras o buscar producto por SKU / nombre + Enter..."
              className="w-full rounded-lg border border-zinc-300 py-2 pr-9 pl-9 text-sm outline-none focus:border-zinc-900"
            />
            <Barcode className="pointer-events-none absolute top-2.5 right-3 h-4 w-4 text-zinc-400" />
          </div>

          {visibleSearchResults.length > 0 && (
            <div className="mt-2 divide-y divide-zinc-100 rounded-lg border border-zinc-200 bg-white shadow-sm">
              {visibleSearchResults.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => addProductToCart(p)}
                  className="flex w-full items-center justify-between px-3 py-2 text-left text-sm hover:bg-zinc-50"
                >
                  <div>
                    <p className="font-medium text-zinc-900">{p.name}</p>
                    <p className="font-mono text-xs text-zinc-500">
                      {p.sku} {p.barcode ? `· ${p.barcode}` : ""} · Stock:{" "}
                      {p.currentStock} u.
                    </p>
                  </div>
                  <span className="font-semibold text-zinc-900">
                    {formatARS(p.salePrice)}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {feedback && (
          <div
            className={`rounded-lg border px-3 py-2 text-xs ${
              feedback.type === "error"
                ? "border-red-200 bg-red-50 text-red-700"
                : "border-emerald-200 bg-emerald-50 text-emerald-800"
            }`}
          >
            {feedback.text}
          </div>
        )}

        <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-zinc-200 bg-zinc-50 text-xs uppercase text-zinc-500">
              <tr>
                <th className="px-4 py-3">Producto</th>
                <th className="px-4 py-3 text-center">Cantidad</th>
                <th className="px-4 py-3 text-right">Precio Unit.</th>
                <th className="px-4 py-3 text-right">Subtotal</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {cart.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-12 text-center text-zinc-400">
                    <ShoppingCart className="mx-auto mb-2 h-8 w-8 opacity-40" />
                    Escaneá o buscá un artículo para iniciar la venta.
                  </td>
                </tr>
              ) : (
                cart.map((line) => (
                  <tr key={line.product.id}>
                    <td className="px-4 py-3">
                      <p className="font-medium text-zinc-900">
                        {line.product.name}
                      </p>
                      <p className="font-mono text-xs text-zinc-400">
                        {line.product.sku} · Stock: {line.product.currentStock}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setCart((prev) =>
                              prev
                                .map((l) =>
                                  l.product.id === line.product.id
                                    ? { ...l, quantity: l.quantity - 1 }
                                    : l,
                                )
                                .filter((l) => l.quantity > 0),
                            )
                          }
                          className="rounded border border-zinc-300 p-1 hover:bg-zinc-100"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <input
                          type="number"
                          min="1"
                          value={line.quantity}
                          onChange={(e) => {
                            const next = Math.max(
                              1,
                              Number(e.target.value) || 1,
                            );
                            setCart((prev) =>
                              prev.map((l) =>
                                l.product.id === line.product.id
                                  ? { ...l, quantity: next }
                                  : l,
                              ),
                            );
                          }}
                          className="w-14 rounded border border-zinc-300 py-1 text-center text-xs font-semibold"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setCart((prev) =>
                              prev.map((l) =>
                                l.product.id === line.product.id
                                  ? { ...l, quantity: l.quantity + 1 }
                                  : l,
                              ),
                            )
                          }
                          className="rounded border border-zinc-300 p-1 hover:bg-zinc-100"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={line.unitPrice}
                        onChange={(e) => {
                          const price = Math.max(
                            0,
                            Number(e.target.value) || 0,
                          );
                          setCart((prev) =>
                            prev.map((l) =>
                              l.product.id === line.product.id
                                ? { ...l, unitPrice: price }
                                : l,
                            ),
                          );
                        }}
                        className="w-24 rounded border border-zinc-200 px-2 py-1 text-right text-xs"
                      />
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-zinc-900">
                      {formatARS(line.quantity * line.unitPrice)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          setCart((prev) =>
                            prev.filter((l) => l.product.id !== line.product.id),
                          )
                        }
                        className="rounded p-1 text-zinc-400 hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Columna derecha: Cliente, Comprobante, Cobro (simple o combinado) */}
      <div className="space-y-4">
        <div className="space-y-4 rounded-xl border border-zinc-200 bg-white p-5">
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase text-zinc-500">
              Cliente
            </label>
            <select
              value={selectedCustomerId}
              onChange={(e) => setSelectedCustomerId(e.target.value)}
              className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm"
            >
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.businessName}
                  {c.docNumber ? ` (${formatCuit(c.docNumber)})` : ""}
                </option>
              ))}
            </select>
            {selectedCustomer && !selectedCustomer.isGenericFinal && (
              <p className="mt-1 text-xs text-zinc-500">
                IVA: {selectedCustomer.ivaCondition.replace(/_/g, " ")} · Saldo
                Cta. Cte.:{" "}
                <strong>{formatARS(selectedCustomer.currentBalance)}</strong>
              </p>
            )}
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase text-zinc-500">
              Tipo de comprobante
            </label>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  ["FACTURA_ARCA", "Factura ARCA"],
                  ["REMITO", "Remito"],
                  ["PRESUPUESTO", "Presupuesto"],
                ] as const
              ).map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setDocumentMode(mode)}
                  className={`rounded-lg border px-2 py-2 text-xs font-medium transition ${
                    documentMode === mode
                      ? "border-zinc-900 bg-zinc-900 text-white"
                      : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <p className="mt-1 text-[11px] text-zinc-500">
              {documentMode === "FACTURA_ARCA" &&
                "Asigna Factura A/B/C automáticamente, descuenta stock y solicita CAE."}
              {documentMode === "REMITO" &&
                "Entrega interna con numeración correlativa y descuento de stock."}
              {documentMode === "PRESUPUESTO" &&
                "No fiscal. No descuenta stock hasta convertirse en venta."}
            </p>
          </div>

          {documentMode !== "PRESUPUESTO" && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold uppercase text-zinc-500">
                  Medio de pago
                </label>
                {!splitPayments ? (
                  <button
                    type="button"
                    onClick={enableSplitPayments}
                    className="text-[11px] font-medium text-zinc-700 underline hover:text-zinc-950"
                  >
                    + Dividir pago
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setSplitPayments(null)}
                    className="text-[11px] font-medium text-zinc-500 underline hover:text-zinc-900"
                  >
                    Pago único
                  </button>
                )}
              </div>

              {!splitPayments ? (
                <>
                  <select
                    value={singleMethod}
                    onChange={(e) =>
                      setSingleMethod(e.target.value as PaymentMethod)
                    }
                    className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="EFECTIVO">Efectivo</option>
                    <option value="TRANSFERENCIA">Transferencia</option>
                    <option value="TARJETA_DEBITO">Tarjeta Débito</option>
                    <option value="TARJETA_CREDITO">Tarjeta Crédito</option>
                    <option
                      value="CUENTA_CORRIENTE"
                      disabled={selectedCustomer?.isGenericFinal}
                    >
                      Cuenta Corriente
                      {selectedCustomer?.isGenericFinal
                        ? " (elegí un cliente)"
                        : ""}
                    </option>
                  </select>

                  {singleMethod !== "EFECTIVO" &&
                    singleMethod !== "CUENTA_CORRIENTE" && (
                      <input
                        value={singleRef}
                        onChange={(e) => setSingleRef(e.target.value)}
                        placeholder="Referencia / nro cupón (opcional)"
                        className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-xs"
                      />
                    )}
                </>
              ) : (
                <div className="space-y-2 rounded-lg bg-zinc-50 p-2.5">
                  {splitPayments.map((line, idx) => (
                    <div key={line.id} className="flex items-center gap-1.5">
                      <select
                        value={line.method}
                        onChange={(e) =>
                          setSplitPayments((prev) =>
                            (prev ?? []).map((p, i) =>
                              i === idx
                                ? {
                                    ...p,
                                    method: e.target.value as PaymentMethod,
                                  }
                                : p,
                            ),
                          )
                        }
                        className="flex-1 rounded-lg border border-zinc-300 bg-white px-2 py-1.5 text-xs"
                      >
                        <option value="EFECTIVO">Efectivo</option>
                        <option value="TRANSFERENCIA">Transferencia</option>
                        <option value="TARJETA_DEBITO">Débito</option>
                        <option value="TARJETA_CREDITO">Crédito</option>
                        <option
                          value="CUENTA_CORRIENTE"
                          disabled={selectedCustomer?.isGenericFinal}
                        >
                          Cta. Cte.
                        </option>
                      </select>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={line.amount}
                        onChange={(e) =>
                          setSplitPayments((prev) =>
                            (prev ?? []).map((p, i) =>
                              i === idx ? { ...p, amount: e.target.value } : p,
                            ),
                          )
                        }
                        placeholder="Monto"
                        className="w-24 rounded-lg border border-zinc-300 bg-white px-2 py-1.5 text-right text-xs font-medium"
                      />
                      {splitPayments.length > 2 && (
                        <button
                          type="button"
                          onClick={() =>
                            setSplitPayments((prev) =>
                              (prev ?? []).filter((_, i) => i !== idx),
                            )
                          }
                          className="rounded p-1 text-zinc-400 hover:text-red-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                  <div className="flex items-center justify-between pt-1 text-[11px]">
                    <button
                      type="button"
                      onClick={() =>
                        setSplitPayments((prev) => [
                          ...(prev ?? []),
                          {
                            id: `p-${Date.now()}`,
                            method: "TRANSFERENCIA",
                            amount:
                              splitRemaining > 0 ? String(splitRemaining) : "",
                            reference: "",
                          },
                        ])
                      }
                      className="font-medium text-zinc-700 underline"
                    >
                      + Otro medio
                    </button>
                    <span
                      className={
                        Math.abs(splitRemaining) <= 0.05
                          ? "font-medium text-emerald-700"
                          : "font-semibold text-amber-700"
                      }
                    >
                      {Math.abs(splitRemaining) <= 0.05
                        ? "Cuadra exacto"
                        : `Diferencia: ${formatARS(splitRemaining)}`}
                    </span>
                  </div>
                </div>
              )}
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-semibold uppercase text-zinc-500">
              Notas (opcional)
            </label>
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ej: Retira por mostrador / obra calle 12"
              className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-xs"
            />
          </div>

          <div className="border-t border-zinc-200 pt-4">
            <div className="flex items-baseline justify-between">
              <span className="text-sm font-medium text-zinc-600">Total</span>
              <span className="text-3xl font-bold tracking-tight text-zinc-950">
                {formatARS(cartTotal)}
              </span>
            </div>

            <button
              type="button"
              disabled={submitting || cart.length === 0}
              onClick={() => void handleEmitSale()}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-zinc-900 px-4 py-3 text-sm font-semibold text-white transition hover:bg-zinc-800 disabled:opacity-40"
            >
              <CheckCircle2 className="h-4 w-4" />
              {submitting
                ? "Procesando..."
                : documentMode === "PRESUPUESTO"
                  ? "Guardar Presupuesto (F8)"
                  : documentMode === "REMITO"
                    ? "Emitir Remito (F8)"
                    : "Emitir Factura ARCA (F8)"}
            </button>
          </div>
        </div>
      </div>

      {emittedDoc && (
        <DocumentPrintModal
          document={emittedDoc}
          onClose={() => setEmittedDoc(null)}
        />
      )}
    </div>
  );
}
