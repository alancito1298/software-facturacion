"use client";

import { use, useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowLeft, PlusCircle, X } from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api-client";
import { formatARS, formatCuit, formatDateTime } from "@/lib/formatters";
import type { CurrentAccountStatement, PaymentMethod } from "@/types/api";

export default function ClienteAccountPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const [statement, setStatement] = useState<CurrentAccountStatement | null>(
    null,
  );
  const [loading, setLoading] = useState(true);
  const [showPayModal, setShowPayModal] = useState(false);

  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<Exclude<PaymentMethod, "CUENTA_CORRIENTE">>(
    "EFECTIVO",
  );
  const [reference, setReference] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadStatement = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch<CurrentAccountStatement>(
        `/customers/${id}/account`,
      );
      setStatement(data);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    let active = true;
    apiFetch<CurrentAccountStatement>(`/customers/${id}/account`)
      .then((data) => {
        if (active) setStatement(data);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id]);

  const handleRecordPayment = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await apiFetch(`/customers/${id}/payments`, {
        method: "POST",
        body: JSON.stringify({
          amount: Number(amount),
          method,
          reference: reference.trim() || undefined,
          notes: notes.trim() || undefined,
        }),
      });
      setShowPayModal(false);
      setAmount("");
      setReference("");
      setNotes("");
      await loadStatement();
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "No se pudo registrar el pago",
      );
    } finally {
      setSaving(false);
    }
  };

  if (loading || !statement) {
    return (
      <p className="text-sm text-zinc-500">Cargando cuenta corriente...</p>
    );
  }

  const balance = Number(statement.customer.currentBalance);

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            href="/clientes"
            className="mb-1 inline-flex items-center gap-1 text-xs text-zinc-500 hover:text-zinc-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Volver a Clientes
          </Link>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">
            {statement.customer.businessName}
          </h1>
          <p className="text-xs text-zinc-500">
            {statement.customer.docType}{" "}
            {formatCuit(statement.customer.docNumber)} ·{" "}
            {statement.customer.ivaCondition}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setAmount(balance > 0 ? String(balance) : "");
            setShowPayModal(true);
          }}
          className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-zinc-800 sm:w-auto sm:py-2"
        >
          <PlusCircle className="h-4 w-4" />
          Registrar pago (Recibo)
        </button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-xl border border-zinc-200 bg-white p-5">
          <p className="text-xs font-medium uppercase text-zinc-500">
            Saldo actual en cuenta corriente
          </p>
          <p
            className={`mt-2 text-3xl font-semibold ${
              balance > 0 ? "text-red-600" : "text-emerald-700"
            }`}
          >
            {formatARS(balance)}
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            {balance > 0
              ? "Saldo deudor pendiente de cobro"
              : "Cuenta al día o saldo a favor"}
          </p>
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-5">
          <p className="text-xs font-medium uppercase text-zinc-500">
            Límite de crédito habilitado
          </p>
          <p className="mt-2 text-3xl font-semibold text-zinc-900">
            {statement.customer.creditLimit !== null
              ? formatARS(statement.customer.creditLimit)
              : "Sin límite"}
          </p>
        </div>
      </div>

      <section className="overflow-hidden rounded-xl border border-zinc-200 bg-white">
        <div className="border-b border-zinc-200 px-4 py-3 sm:px-5">
          <h2 className="text-sm font-semibold text-zinc-900">
            Movimientos de Cuenta Corriente
          </h2>
        </div>

        {/* Vista tarjetas en móvil */}
        <div className="md:hidden">
          {statement.movements.length === 0 ? (
            <p className="p-6 text-center text-sm text-zinc-500">
              Sin movimientos registrados.
            </p>
          ) : (
            <div className="divide-y divide-zinc-200">
              {statement.movements.map((mov) => {
                const delta = Number(mov.amountDelta);
                return (
                  <div key={mov.id} className="space-y-1.5 p-3.5">
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-medium text-zinc-900">
                        {mov.description}
                      </p>
                      <span
                        className={`shrink-0 font-bold ${
                          delta > 0 ? "text-red-600" : "text-emerald-700"
                        }`}
                      >
                        {delta > 0 ? `+${formatARS(delta)}` : formatARS(delta)}
                      </span>
                    </div>
                    {mov.payment?.reference && (
                      <p className="text-xs text-zinc-500">
                        Ref: {mov.payment.reference}
                      </p>
                    )}
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500">
                      <span>
                        {formatDateTime(mov.createdAt)} · {mov.user.username}
                      </span>
                      <span className="font-semibold text-zinc-800">
                        Saldo: {formatARS(mov.balanceAfter)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Vista tabla en tablet y escritorio */}
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-zinc-200 bg-zinc-50 text-xs uppercase text-zinc-500">
              <tr>
                <th className="px-4 py-3">Fecha</th>
                <th className="px-4 py-3">Detalle</th>
                <th className="px-4 py-3">Operador</th>
                <th className="px-4 py-3 text-right">Importe</th>
                <th className="px-4 py-3 text-right">Saldo</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {statement.movements.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-8 text-center text-zinc-500">
                    Sin movimientos registrados.
                  </td>
                </tr>
              ) : (
                statement.movements.map((mov) => {
                  const delta = Number(mov.amountDelta);
                  return (
                    <tr key={mov.id} className="hover:bg-zinc-50">
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-zinc-500">
                        {formatDateTime(mov.createdAt)}
                      </td>
                      <td className="px-4 py-3 text-zinc-900">
                        <p className="font-medium">{mov.description}</p>
                        {mov.payment?.reference && (
                          <p className="text-xs text-zinc-500">
                            Ref: {mov.payment.reference}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-zinc-500">
                        {mov.user.username}
                      </td>
                      <td
                        className={`whitespace-nowrap px-4 py-3 text-right font-semibold ${
                          delta > 0 ? "text-red-600" : "text-emerald-700"
                        }`}
                      >
                        {delta > 0 ? `+${formatARS(delta)}` : formatARS(delta)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right font-medium text-zinc-900">
                        {formatARS(mov.balanceAfter)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {showPayModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-3 sm:p-4">
          <div className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-2xl border border-zinc-200 bg-white p-4 shadow-xl sm:p-6">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-semibold text-zinc-900">
                Registrar pago en cuenta corriente
              </h2>
              <button
                type="button"
                onClick={() => setShowPayModal(false)}
                className="rounded-lg p-1 text-zinc-500 hover:bg-zinc-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleRecordPayment} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-700">
                  Monto recibido (ARS) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm font-semibold"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-700">
                  Medio de pago
                </label>
                <select
                  value={method}
                  onChange={(e) =>
                    setMethod(
                      e.target.value as Exclude<
                        PaymentMethod,
                        "CUENTA_CORRIENTE"
                      >,
                    )
                  }
                  className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="EFECTIVO">Efectivo</option>
                  <option value="TRANSFERENCIA">Transferencia</option>
                  <option value="TARJETA_DEBITO">Tarjeta Débito</option>
                  <option value="TARJETA_CREDITO">Tarjeta Crédito</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-700">
                  Referencia / Comprobante
                </label>
                <input
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                  placeholder="Nro transferencia o cupón"
                  className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-700">
                  Observaciones
                </label>
                <input
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                />
              </div>

              {error && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {error}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowPayModal(false)}
                  className="rounded-lg border border-zinc-300 px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
                >
                  {saving ? "Registrando..." : "Confirmar recibo"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
