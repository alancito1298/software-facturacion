"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  ArrowDownCircle,
  ArrowUpCircle,
  Calendar,
  CheckCircle2,
  Download,
  Lock,
  Plus,
  Printer,
  RefreshCw,
  Save,
  Trash2,
  Unlock,
  Wallet,
} from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api-client";
import { formatARS, formatDateTime } from "@/lib/formatters";
import type {
  CashMovementType,
  DailyReportDetailResponse,
  DailyReportRecord,
  PaymentMethod,
} from "@/types/api";

function getTodayArgentina(): string {
  const now = new Date();
  const ar = new Date(now.getTime() - 3 * 60 * 60 * 1000);
  return ar.toISOString().slice(0, 10);
}

export default function ParteDiarioPage() {
  const [selectedDate, setSelectedDate] = useState<string>(getTodayArgentina);
  const [detail, setDetail] = useState<DailyReportDetailResponse | null>(null);
  const [history, setHistory] = useState<DailyReportRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Arqueo editable
  const [openingBalance, setOpeningBalance] = useState("0");
  const [countedCash, setCountedCash] = useState("");
  const [notes, setNotes] = useState("");

  // Nuevo movimiento manual
  const [mvType, setMvType] = useState<CashMovementType>("EXPENSE");
  const [mvAmount, setMvAmount] = useState("");
  const [mvMethod, setMvMethod] = useState<PaymentMethod>("EFECTIVO");
  const [mvCategory, setMvCategory] = useState("");
  const [mvDescription, setMvDescription] = useState("");
  const [addingMv, setAddingMv] = useState(false);

  const [feedback, setFeedback] = useState<{
    type: "ok" | "error";
    text: string;
  } | null>(null);

  const syncFormFromReport = (report: DailyReportRecord) => {
    setOpeningBalance(String(Number(report.openingBalance)));
    setCountedCash(
      report.countedCash !== null ? String(Number(report.countedCash)) : "",
    );
    setNotes(report.notes ?? "");
  };

  const loadHistory = useCallback(async () => {
    try {
      const list = await apiFetch<DailyReportRecord[]>(
        "/daily-reports?limit=31",
      );
      setHistory(list);
    } catch {
      // ignore
    }
  }, []);

  const loadDate = useCallback(
    async (dateStr: string) => {
      setLoading(true);
      setFeedback(null);
      try {
        const res = await apiFetch<DailyReportDetailResponse>(
          `/daily-reports/by-date/${encodeURIComponent(dateStr)}`,
        );
        setDetail(res);
        syncFormFromReport(res.report);
        void loadHistory();
      } catch (err) {
        setFeedback({
          type: "error",
          text:
            err instanceof ApiError
              ? err.message
              : "No se pudo cargar el parte diario.",
        });
      } finally {
        setLoading(false);
      }
    },
    [loadHistory],
  );

  useEffect(() => {
    void loadDate(selectedDate);
  }, [selectedDate, loadDate]);

  const report = detail?.report ?? null;
  const isClosed = report?.status === "CLOSED";

  const handleSaveReport = async () => {
    if (!report) return;
    setSaving(true);
    setFeedback(null);
    try {
      const updated = await apiFetch<DailyReportDetailResponse>(
        `/daily-reports/${encodeURIComponent(selectedDate)}`,
        {
          method: "PATCH",
          body: JSON.stringify({
            openingBalance: Number(openingBalance) || 0,
            countedCash:
              countedCash.trim() !== "" ? Number(countedCash) : null,
            notes: notes.trim() || null,
          }),
        },
      );
      setDetail(updated);
      syncFormFromReport(updated.report);
      void loadHistory();
      setFeedback({
        type: "ok",
        text: "Parte diario guardado y sincronizado en la base de datos.",
      });
    } catch (err) {
      setFeedback({
        type: "error",
        text:
          err instanceof ApiError
            ? err.message
            : "Error al guardar el parte diario.",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleCloseReport = async () => {
    if (!report) return;
    setSaving(true);
    setFeedback(null);
    try {
      // Primero guardamos fondo inicial por si lo modificó antes de cerrar
      await apiFetch(`/daily-reports/${encodeURIComponent(selectedDate)}`, {
        method: "PATCH",
        body: JSON.stringify({
          openingBalance: Number(openingBalance) || 0,
          notes: notes.trim() || null,
        }),
      });
      const closed = await apiFetch<DailyReportDetailResponse>(
        `/daily-reports/${encodeURIComponent(selectedDate)}/close`,
        {
          method: "POST",
          body: JSON.stringify({
            countedCash:
              countedCash.trim() !== "" ? Number(countedCash) : undefined,
            notes: notes.trim() || null,
          }),
        },
      );
      setDetail(closed);
      syncFormFromReport(closed.report);
      void loadHistory();
      setFeedback({
        type: "ok",
        text: `Parte diario del ${selectedDate} cerrado y archivado correctamente.`,
      });
    } catch (err) {
      setFeedback({
        type: "error",
        text:
          err instanceof ApiError
            ? err.message
            : "Error al cerrar el parte diario.",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleReopenReport = async () => {
    setSaving(true);
    setFeedback(null);
    try {
      const reopened = await apiFetch<DailyReportDetailResponse>(
        `/daily-reports/${encodeURIComponent(selectedDate)}/reopen`,
        { method: "POST" },
      );
      setDetail(reopened);
      syncFormFromReport(reopened.report);
      void loadHistory();
      setFeedback({
        type: "ok",
        text: `Parte diario del ${selectedDate} reabierto y recalculado.`,
      });
    } catch (err) {
      setFeedback({
        type: "error",
        text:
          err instanceof ApiError
            ? err.message
            : "Error al reabrir el parte diario.",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleAddMovement = async (e: FormEvent) => {
    e.preventDefault();
    const amountNum = Number(mvAmount);
    if (!amountNum || amountNum <= 0 || !mvDescription.trim()) return;
    setAddingMv(true);
    setFeedback(null);
    try {
      const updated = await apiFetch<DailyReportDetailResponse>(
        `/daily-reports/${encodeURIComponent(selectedDate)}/movements`,
        {
          method: "POST",
          body: JSON.stringify({
            type: mvType,
            amount: amountNum,
            method: mvMethod,
            category: mvCategory.trim() || undefined,
            description: mvDescription.trim(),
          }),
        },
      );
      setDetail(updated);
      syncFormFromReport(updated.report);
      setMvAmount("");
      setMvCategory("");
      setMvDescription("");
      void loadHistory();
      setFeedback({
        type: "ok",
        text: "Movimiento de caja registrado y parte diario actualizado.",
      });
    } catch (err) {
      setFeedback({
        type: "error",
        text:
          err instanceof ApiError
            ? err.message
            : "No se pudo registrar el movimiento.",
      });
    } finally {
      setAddingMv(false);
    }
  };

  const handleDeleteMovement = async (movementId: string) => {
    setFeedback(null);
    try {
      const updated = await apiFetch<DailyReportDetailResponse>(
        `/daily-reports/${encodeURIComponent(selectedDate)}/movements/${movementId}`,
        { method: "DELETE" },
      );
      setDetail(updated);
      syncFormFromReport(updated.report);
      void loadHistory();
    } catch (err) {
      setFeedback({
        type: "error",
        text:
          err instanceof ApiError
            ? err.message
            : "No se pudo eliminar el movimiento.",
      });
    }
  };

  const exportCsv = () => {
    if (!detail) return;
    const r = detail.report;
    const rows: string[][] = [
      ["Parte Diario", r.reportDate],
      ["Estado", r.status === "CLOSED" ? "CERRADO" : "ABIERTO"],
      ["Fondo Inicial", r.openingBalance],
      ["Ventas Netas", r.netSalesTotal],
      ["Facturas", r.invoicesTotal],
      ["Remitos", r.remitosTotal],
      ["Notas de Credito", r.creditNotesTotal],
      ["Efectivo Ventas", r.cashSalesTotal],
      ["Transferencia Ventas", r.transferSalesTotal],
      ["Debito Ventas", r.debitSalesTotal],
      ["Credito Ventas", r.creditSalesTotal],
      ["Cuenta Corriente Ventas", r.currentAccountTotal],
      ["Cobros Cta Cte Total", r.customerPaymentsTotal],
      ["Cobros Cta Cte Efectivo", r.customerPaymentsCash],
      ["Ingresos Manuales", r.manualIncomeTotal],
      ["Egresos Manuales", r.manualExpenseTotal],
      ["Efectivo Esperado", r.expectedCash],
      ["Efectivo Contado", r.countedCash ?? ""],
      ["Diferencia", r.cashDifference],
      ["Observaciones", r.notes ?? ""],
    ];
    const csv = rows
      .map((line) =>
        line.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(","),
      )
      .join("\n");
    const blob = new Blob([`\uFEFF${csv}`], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `parte-diario-${r.reportDate}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const liveExpectedCash = report ? Number(report.expectedCash) : 0;
  const liveDiff =
    countedCash.trim() !== ""
      ? Number(countedCash) - liveExpectedCash
      : report
        ? Number(report.cashDifference)
        : 0;

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      {/* Barra superior: Selector de fecha y acciones */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-white p-4 print:hidden">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <Calendar className="h-5 w-5 text-zinc-700" />
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => {
                if (e.target.value) setSelectedDate(e.target.value);
              }}
              className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-bold text-zinc-950"
            />
          </div>

          <button
            type="button"
            onClick={() => setSelectedDate(getTodayArgentina())}
            className="rounded-lg border border-zinc-300 bg-zinc-50 px-3 py-2 text-xs font-bold text-zinc-800 hover:bg-zinc-100"
          >
            Hoy
          </button>

          {report && (
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border-2 px-3 py-1 text-xs font-extrabold ${
                isClosed
                  ? "border-emerald-600 bg-emerald-100 text-emerald-900"
                  : "border-amber-500 bg-amber-100 text-amber-950"
              }`}
            >
              {isClosed ? (
                <>
                  <Lock className="h-3.5 w-3.5" /> CERRADO
                </>
              ) : (
                <>
                  <Unlock className="h-3.5 w-3.5" /> ABIERTO · Auto-guardado
                </>
              )}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadDate(selectedDate)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs font-bold text-zinc-800 hover:bg-zinc-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            Sincronizar
          </button>
          <button
            type="button"
            onClick={exportCsv}
            disabled={!detail}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs font-bold text-zinc-800 hover:bg-zinc-50"
          >
            <Download className="h-4 w-4" />
            Exportar CSV
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-4 py-2 text-xs font-bold text-white hover:bg-zinc-800"
          >
            <Printer className="h-4 w-4" />
            Imprimir Parte
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`flex items-center gap-2 rounded-xl border-2 px-4 py-3 text-sm font-semibold print:hidden ${
            feedback.type === "ok"
              ? "border-emerald-500 bg-emerald-50 text-emerald-900"
              : "border-red-500 bg-red-50 text-red-800"
          }`}
        >
          <CheckCircle2 className="h-5 w-5 shrink-0" />
          <span>{feedback.text}</span>
        </div>
      )}

      {loading || !report || !detail ? (
        <div className="rounded-xl border border-zinc-200 bg-white p-10 text-center text-sm text-zinc-600">
          Cargando parte diario del {selectedDate}...
        </div>
      ) : (
        <>
          {/* KPIs principales */}
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
            <div className="rounded-xl border border-zinc-200 bg-white p-4 sm:p-5">
              <p className="text-xs font-bold uppercase text-zinc-600">
                Ventas Netas ({report.salesCount} comp.)
              </p>
              <p className="mt-2 break-words text-2xl font-extrabold text-zinc-950 sm:text-3xl">
                {formatARS(report.netSalesTotal)}
              </p>
              <p className="mt-1 text-xs text-zinc-600">
                Facturas: {formatARS(report.invoicesTotal)} · Remitos:{" "}
                {formatARS(report.remitosTotal)}
              </p>
            </div>

            <div className="rounded-xl border border-zinc-200 bg-white p-4 sm:p-5">
              <div className="flex items-center justify-between text-zinc-600">
                <p className="text-xs font-bold uppercase">
                  Efectivo Esperado en Caja
                </p>
                <Wallet className="h-5 w-5 shrink-0 text-emerald-700" />
              </div>
              <p className="mt-2 break-words text-2xl font-extrabold text-emerald-800 sm:text-3xl">
                {formatARS(report.expectedCash)}
              </p>
              <p className="mt-1 text-xs text-zinc-600">
                Fondo: {formatARS(report.openingBalance)} + Efvo. ventas/cobros
              </p>
            </div>

            <div className="rounded-xl border border-zinc-200 bg-white p-4 sm:p-5">
              <p className="text-xs font-bold uppercase text-zinc-600">
                Cobros Cuenta Corriente
              </p>
              <p className="mt-2 break-words text-2xl font-extrabold text-zinc-950 sm:text-3xl">
                {formatARS(report.customerPaymentsTotal)}
              </p>
              <p className="mt-1 text-xs text-zinc-600">
                En efectivo: {formatARS(report.customerPaymentsCash)} (
                {detail.customerPayments.length} recibos)
              </p>
            </div>

            <div className="rounded-xl border border-zinc-200 bg-white p-4 sm:p-5">
              <p className="text-xs font-bold uppercase text-zinc-600">
                Movimientos Manuales
              </p>
              <p className="mt-2 break-words text-lg font-extrabold text-emerald-700 sm:text-xl">
                + {formatARS(report.manualIncomeTotal)}
              </p>
              <p className="break-words text-lg font-extrabold text-red-700 sm:text-xl">
                - {formatARS(report.manualExpenseTotal)}
              </p>
            </div>
          </div>

          {/* Desglose + Arqueo de Caja */}
          <div className="grid gap-5 lg:grid-cols-12">
            {/* Desglose por Medio de Pago y Comprobante */}
            <div className="space-y-5 lg:col-span-6">
              <section className="rounded-xl border border-zinc-200 bg-white p-5">
                <h2 className="mb-3 text-base font-bold text-zinc-950">
                  Desglose de ventas por medio de pago
                </h2>
                <div className="divide-y divide-zinc-200 text-sm">
                  {[
                    ["Efectivo", report.cashSalesTotal],
                    ["Transferencia", report.transferSalesTotal],
                    ["Tarjeta Débito", report.debitSalesTotal],
                    ["Tarjeta Crédito", report.creditSalesTotal],
                    ["Cuenta Corriente (Fiado)", report.currentAccountTotal],
                  ].map(([label, val]) => (
                    <div
                      key={label as string}
                      className="flex items-center justify-between py-2.5"
                    >
                      <span className="font-medium text-zinc-800">{label}</span>
                      <span className="text-base font-bold text-zinc-950">
                        {formatARS(val as string)}
                      </span>
                    </div>
                  ))}
                </div>
              </section>

              <section className="rounded-xl border border-zinc-200 bg-white p-5">
                <h2 className="mb-3 text-base font-bold text-zinc-950">
                  Resumen por tipo de comprobante
                </h2>
                <div className="divide-y divide-zinc-200 text-sm">
                  <div className="flex justify-between py-2">
                    <span>Facturas / Notas de Débito</span>
                    <span className="font-bold">
                      {formatARS(report.invoicesTotal)}
                    </span>
                  </div>
                  <div className="flex justify-between py-2">
                    <span>Remitos</span>
                    <span className="font-bold">
                      {formatARS(report.remitosTotal)}
                    </span>
                  </div>
                  <div className="flex justify-between py-2 text-red-700">
                    <span>Notas de Crédito (devoluciones)</span>
                    <span className="font-bold">
                      - {formatARS(report.creditNotesTotal)}
                    </span>
                  </div>
                  <div className="flex justify-between py-2 text-zinc-600">
                    <span>Presupuestos emitidos (no suman a caja)</span>
                    <span className="font-bold">{report.budgetsCount} u.</span>
                  </div>
                </div>
              </section>
            </div>

            {/* Arqueo y Cierre de Caja */}
            <section className="space-y-4 rounded-xl border border-zinc-200 bg-white p-4 sm:p-5 lg:col-span-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-bold text-zinc-950">
                  Arqueo y Cierre del Parte Diario
                </h2>
                <span className="text-xs text-zinc-600">
                  Últ. guardado: {formatDateTime(report.lastSyncedAt)}
                </span>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-zinc-700">
                    Fondo inicial de caja (ARS)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    disabled={isClosed}
                    value={openingBalance}
                    onChange={(e) => setOpeningBalance(e.target.value)}
                    className="w-full rounded-lg border border-zinc-300 px-3 py-2.5 text-base font-bold disabled:bg-zinc-100"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-zinc-700">
                    Efectivo físico contado (ARS)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    disabled={isClosed}
                    value={countedCash}
                    onChange={(e) => setCountedCash(e.target.value)}
                    placeholder={String(liveExpectedCash)}
                    className="w-full rounded-lg border border-zinc-300 px-3 py-2.5 text-base font-bold disabled:bg-zinc-100"
                  />
                </div>
              </div>

              <div className="rounded-xl border-2 border-zinc-300 bg-zinc-50 p-4">
                <div className="flex justify-between text-sm">
                  <span className="font-semibold text-zinc-700">
                    Efectivo esperado según sistema:
                  </span>
                  <span className="font-extrabold text-zinc-950">
                    {formatARS(liveExpectedCash)}
                  </span>
                </div>
                <div className="mt-2 flex justify-between border-t border-zinc-300 pt-2 text-base">
                  <span className="font-bold text-zinc-800">
                    Diferencia de caja:
                  </span>
                  <span
                    className={`font-extrabold ${
                      Math.abs(liveDiff) < 0.01
                        ? "text-emerald-700"
                        : liveDiff > 0
                          ? "text-blue-700"
                          : "text-red-700"
                    }`}
                  >
                    {liveDiff > 0 ? "+" : ""}
                    {formatARS(liveDiff)}
                    {Math.abs(liveDiff) < 0.01
                      ? " (Cuadra exacto)"
                      : liveDiff > 0
                        ? " (Sobrante)"
                        : " (Faltante)"}
                  </span>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-zinc-700">
                  Observaciones del día
                </label>
                <textarea
                  rows={3}
                  disabled={isClosed}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Ej: Retiro de efectivo del dueño, novedades del turno..."
                  className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm disabled:bg-zinc-100"
                />
              </div>

              <div className="flex flex-col gap-2 pt-1 sm:flex-row print:hidden">
                {!isClosed ? (
                  <>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleSaveReport()}
                      className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border-2 border-zinc-900 bg-white px-4 py-3 text-sm font-bold text-zinc-950 hover:bg-zinc-100 disabled:opacity-50"
                    >
                      <Save className="h-4 w-4" />
                      {saving ? "Guardando..." : "Guardar parte"}
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleCloseReport()}
                      className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-3 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-50"
                    >
                      <Lock className="h-4 w-4" />
                      Cerrar parte del día
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleReopenReport()}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl border-2 border-amber-600 bg-amber-50 px-4 py-3 text-sm font-bold text-amber-950 hover:bg-amber-100 disabled:opacity-50"
                  >
                    <Unlock className="h-4 w-4" />
                    Reabrir parte diario para corregir
                  </button>
                )}
              </div>
            </section>
          </div>

          {/* Movimientos manuales de caja (Ingresos / Egresos / Gastos) */}
          <section className="space-y-4 rounded-xl border border-zinc-200 bg-white p-5">
            <h2 className="text-base font-bold text-zinc-950">
              Ingresos y egresos manuales de caja (gastos, fletes, retiros)
            </h2>

            {!isClosed && (
              <form
                onSubmit={handleAddMovement}
                className="grid grid-cols-1 gap-3 rounded-xl border border-zinc-200 bg-zinc-50 p-3.5 sm:grid-cols-2 lg:grid-cols-12 print:hidden"
              >
                <select
                  value={mvType}
                  onChange={(e) =>
                    setMvType(e.target.value as CashMovementType)
                  }
                  className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-bold lg:col-span-2"
                >
                  <option value="EXPENSE">Egreso / Gasto (-)</option>
                  <option value="INCOME">Ingreso (+)</option>
                </select>

                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={mvAmount}
                  onChange={(e) => setMvAmount(e.target.value)}
                  placeholder="Monto ARS"
                  className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-bold lg:col-span-2"
                />

                <select
                  value={mvMethod}
                  onChange={(e) => setMvMethod(e.target.value as PaymentMethod)}
                  className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm lg:col-span-2"
                >
                  <option value="EFECTIVO">Efectivo</option>
                  <option value="TRANSFERENCIA">Transferencia</option>
                  <option value="TARJETA_DEBITO">Débito</option>
                  <option value="TARJETA_CREDITO">Crédito</option>
                </select>

                <input
                  value={mvCategory}
                  onChange={(e) => setMvCategory(e.target.value)}
                  placeholder="Rubro (ej. Flete, Retiro)"
                  className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm lg:col-span-2"
                />

                <input
                  required
                  value={mvDescription}
                  onChange={(e) => setMvDescription(e.target.value)}
                  placeholder="Descripción del movimiento..."
                  className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm sm:col-span-2 lg:col-span-3"
                />

                <button
                  type="submit"
                  disabled={addingMv}
                  className="inline-flex w-full items-center justify-center gap-1 rounded-lg bg-zinc-900 px-3 py-2 text-sm font-bold text-white hover:bg-zinc-800 disabled:opacity-50 sm:col-span-2 lg:col-span-1"
                >
                  <Plus className="h-4 w-4" />
                  Sumar
                </button>
              </form>
            )}

            {detail.movements.length === 0 ? (
              <p className="text-sm text-zinc-600">
                No hay ingresos ni egresos manuales registrados en esta fecha.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-zinc-200 bg-zinc-50 text-xs uppercase text-zinc-600">
                    <tr>
                      <th className="px-3 py-2.5">Hora</th>
                      <th className="px-3 py-2.5">Tipo</th>
                      <th className="px-3 py-2.5">Concepto</th>
                      <th className="px-3 py-2.5">Medio</th>
                      <th className="px-3 py-2.5 text-right">Importe</th>
                      {!isClosed && <th className="px-3 py-2.5" />}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200">
                    {detail.movements.map((mv) => (
                      <tr key={mv.id}>
                        <td className="px-3 py-2.5 text-xs text-zinc-600">
                          {formatDateTime(mv.createdAt)}
                        </td>
                        <td className="px-3 py-2.5">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold ${
                              mv.type === "INCOME"
                                ? "bg-emerald-100 text-emerald-900"
                                : "bg-red-100 text-red-800"
                            }`}
                          >
                            {mv.type === "INCOME" ? (
                              <ArrowUpCircle className="h-3.5 w-3.5" />
                            ) : (
                              <ArrowDownCircle className="h-3.5 w-3.5" />
                            )}
                            {mv.type === "INCOME" ? "Ingreso" : "Egreso"}
                          </span>
                        </td>
                        <td className="px-3 py-2.5">
                          <p className="font-semibold text-zinc-900">
                            {mv.description}
                          </p>
                          {mv.category && (
                            <p className="text-xs text-zinc-500">
                              {mv.category}
                            </p>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-xs font-medium">
                          {mv.method.replace(/_/g, " ")}
                        </td>
                        <td
                          className={`px-3 py-2.5 text-right text-base font-bold ${
                            mv.type === "INCOME"
                              ? "text-emerald-700"
                              : "text-red-700"
                          }`}
                        >
                          {mv.type === "INCOME" ? "+" : "-"}
                          {formatARS(mv.amount)}
                        </td>
                        {!isClosed && (
                          <td className="px-3 py-2.5 text-right print:hidden">
                            <button
                              type="button"
                              onClick={() => void handleDeleteMovement(mv.id)}
                              className="rounded p-1.5 text-zinc-500 hover:bg-red-50 hover:text-red-700"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Comprobantes del día */}
          <section className="rounded-xl border border-zinc-200 bg-white p-5">
            <h2 className="mb-3 text-base font-bold text-zinc-950">
              Comprobantes emitidos el {selectedDate} ({detail.documents.length})
            </h2>
            {detail.documents.length === 0 ? (
              <p className="text-sm text-zinc-600">
                No se emitieron comprobantes en esta fecha.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-zinc-200 bg-zinc-50 text-xs uppercase text-zinc-600">
                    <tr>
                      <th className="px-3 py-2.5">Hora</th>
                      <th className="px-3 py-2.5">Comprobante</th>
                      <th className="px-3 py-2.5">Cliente</th>
                      <th className="px-3 py-2.5">Pago</th>
                      <th className="px-3 py-2.5 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200">
                    {detail.documents.map((d) => (
                      <tr key={d.id}>
                        <td className="px-3 py-2.5 text-xs text-zinc-600">
                          {formatDateTime(d.issueDate)}
                        </td>
                        <td className="px-3 py-2.5 font-mono text-xs font-bold">
                          {d.type.replace(/_/g, " ")}{" "}
                          {d.number !== null
                            ? `${String(d.pointOfSale).padStart(4, "0")}-${String(d.number).padStart(8, "0")}`
                            : "(PEND.)"}
                        </td>
                        <td className="px-3 py-2.5 font-medium">
                          {d.customerName}
                        </td>
                        <td className="px-3 py-2.5 text-xs">
                          {d.payments.length > 0
                            ? d.payments
                                .map((p) => p.method.replace(/_/g, " "))
                                .join(" + ")
                            : "—"}
                        </td>
                        <td className="px-3 py-2.5 text-right text-base font-bold">
                          {formatARS(d.totalAmount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Historial de Partes Diarios guardados */}
          <section className="rounded-xl border border-zinc-200 bg-white p-5 print:hidden">
            <h2 className="mb-3 text-base font-bold text-zinc-950">
              Historial de Partes Diarios guardados
            </h2>
            {history.length === 0 ? (
              <p className="text-sm text-zinc-600">
                Todavía no hay historial guardado.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-zinc-200 bg-zinc-50 text-xs uppercase text-zinc-600">
                    <tr>
                      <th className="px-3 py-2.5">Fecha</th>
                      <th className="px-3 py-2.5">Estado</th>
                      <th className="px-3 py-2.5 text-right">Ventas Netas</th>
                      <th className="px-3 py-2.5 text-right">Efvo. Esperado</th>
                      <th className="px-3 py-2.5 text-right">Diferencia</th>
                      <th className="px-3 py-2.5 text-right">Acción</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200">
                    {history.map((h) => (
                      <tr
                        key={h.id}
                        className={
                          h.reportDate === selectedDate ? "bg-amber-50/70" : ""
                        }
                      >
                        <td className="px-3 py-2.5 font-mono font-bold">
                          {h.reportDate}
                        </td>
                        <td className="px-3 py-2.5">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                              h.status === "CLOSED"
                                ? "bg-emerald-100 text-emerald-900"
                                : "bg-amber-100 text-amber-950"
                            }`}
                          >
                            {h.status === "CLOSED" ? "CERRADO" : "ABIERTO"}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-right font-bold">
                          {formatARS(h.netSalesTotal)}
                        </td>
                        <td className="px-3 py-2.5 text-right font-semibold">
                          {formatARS(h.expectedCash)}
                        </td>
                        <td className="px-3 py-2.5 text-right font-bold">
                          {formatARS(h.cashDifference)}
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => setSelectedDate(h.reportDate)}
                            className="rounded-lg border border-zinc-300 bg-white px-3 py-1 text-xs font-bold text-zinc-900 hover:bg-zinc-100"
                          >
                            Abrir
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
