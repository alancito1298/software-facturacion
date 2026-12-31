"use client";

import { useCallback, useEffect, useState } from "react";
import {
  FileCheck,
  FileMinus,
  FilePlus,
  Printer,
  RefreshCw,
  Search,
  Wallet,
  X,
} from "lucide-react";
import { DocumentPrintModal } from "@/components/pos/DocumentPrintModal";
import { apiFetch, ApiError } from "@/lib/api-client";
import { formatARS, formatCuit, formatDateTime } from "@/lib/formatters";
import type {
  Customer,
  DocumentRecord,
  DocumentStatus,
  DocumentType,
  PaginatedResponse,
  PaymentMethod,
} from "@/types/api";

const STATUS_BADGE: Record<DocumentStatus, string> = {
  AUTORIZADO: "bg-emerald-100 text-emerald-800",
  EMITIDO: "bg-blue-100 text-blue-800",
  CONVERTIDO: "bg-zinc-200 text-zinc-700",
  PENDIENTE_ARCA: "bg-amber-100 text-amber-800",
  RECHAZADO_ARCA: "bg-red-100 text-red-800",
  DRAFT: "bg-zinc-100 text-zinc-600",
  ANULADO: "bg-red-100 text-red-700",
};

export default function ComprobantesPage() {
  const [docs, setDocs] = useState<DocumentRecord[]>([]);
  const [q, setQ] = useState("");
  const [typeFilter, setTypeFilter] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [customers, setCustomers] = useState<Customer[]>([]);

  const [printDoc, setPrintDoc] = useState<DocumentRecord | null>(null);
  const [ccTarget, setCcTarget] = useState<DocumentRecord | null>(null);
  const [ccCustomerId, setCcCustomerId] = useState("");
  const [ccNotes, setCcNotes] = useState("");
  const [ccSaving, setCcSaving] = useState(false);
  const [ncTarget, setNcTarget] = useState<DocumentRecord | null>(null);
  const [ncRestock, setNcRestock] = useState(true);
  const [ncReason, setNcReason] = useState("Devolución de mercadería");

  const [ndTarget, setNdTarget] = useState<DocumentRecord | null>(null);
  const [ndAmount, setNdAmount] = useState("");
  const [ndConcept, setNdConcept] = useState("Diferencia / cargo adicional");
  const [ndChargeAccount, setNdChargeAccount] = useState(false);

  const [convertTarget, setConvertTarget] = useState<DocumentRecord | null>(
    null,
  );
  const [convertMode, setConvertMode] = useState<"FACTURA_ARCA" | "REMITO">(
    "FACTURA_ARCA",
  );
  const [convertPayment, setConvertPayment] =
    useState<PaymentMethod>("EFECTIVO");

  const loadDocs = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ limit: "50" });
      if (q.trim()) params.set("q", q.trim());
      if (typeFilter) params.set("type", typeFilter);
      if (statusFilter) params.set("status", statusFilter);
      const res = await apiFetch<PaginatedResponse<DocumentRecord>>(
        `/documents?${params.toString()}`,
      );
      setDocs(res.data);
    } finally {
      setLoading(false);
    }
  }, [q, typeFilter, statusFilter]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadDocs();
    }, 200);
    return () => clearTimeout(timer);
  }, [loadDocs]);

  useEffect(() => {
    apiFetch<PaginatedResponse<Customer>>("/customers?limit=200")
      .then((res) => setCustomers(res.data))
      .catch(() => {});
  }, []);

  const namedCustomers = customers.filter((c) => !c.isGenericFinal);

  const openSendToCurrentAccount = (doc: DocumentRecord) => {
    setActionError(null);
    setActionSuccess(null);
    const matchingNamed = namedCustomers.find((c) => c.id === doc.customerId);
    setCcCustomerId(matchingNamed ? matchingNamed.id : "");
    setCcNotes("");
    setCcTarget(doc);
  };

  const handleSendToCurrentAccount = async () => {
    if (!ccTarget || !ccCustomerId) return;
    setCcSaving(true);
    setActionError(null);
    setActionSuccess(null);
    try {
      await apiFetch(`/documents/${ccTarget.id}/send-to-current-account`, {
        method: "POST",
        body: JSON.stringify({
          customerId: ccCustomerId,
          notes: ccNotes.trim() || undefined,
        }),
      });
      const selected = namedCustomers.find((c) => c.id === ccCustomerId);
      setCcTarget(null);
      await loadDocs();
      setActionSuccess(
        `Comprobante enviado a la Cuenta Corriente de ${selected?.businessName ?? "el cliente"} (${formatARS(ccTarget.totalAmount)}).`,
      );
    } catch (err) {
      setActionError(
        err instanceof ApiError
          ? err.message
          : "No se pudo enviar el comprobante a Cuenta Corriente.",
      );
    } finally {
      setCcSaving(false);
    }
  };

  const handleOpenPrint = async (id: string) => {
    const full = await apiFetch<DocumentRecord>(`/documents/${id}`);
    setPrintDoc(full);
  };

  const handleRetryArca = async (id: string) => {
    setActionError(null);
    try {
      await apiFetch(`/documents/${id}/retry-arca`, { method: "POST" });
      await loadDocs();
    } catch (err) {
      setActionError(
        err instanceof ApiError
          ? err.message
          : "No se pudo reintentar la autorización en ARCA.",
      );
    }
  };

  const handleEmitCreditNote = async () => {
    if (!ncTarget) return;
    setActionError(null);
    try {
      const nc = await apiFetch<DocumentRecord>(
        `/documents/${ncTarget.id}/credit-note`,
        {
          method: "POST",
          body: JSON.stringify({
            idempotencyKey: `nc-${ncTarget.id}-${Date.now()}`,
            restockItems: ncRestock,
            creditCurrentAccount: true,
            reason: ncReason,
          }),
        },
      );
      setNcTarget(null);
      await loadDocs();
      setPrintDoc(nc);
    } catch (err) {
      setActionError(
        err instanceof ApiError
          ? err.message
          : "Error emitiendo Nota de Crédito.",
      );
    }
  };

  const handleEmitDebitNote = async () => {
    if (!ndTarget) return;
    setActionError(null);
    try {
      const nd = await apiFetch<DocumentRecord>(
        `/documents/${ndTarget.id}/debit-note`,
        {
          method: "POST",
          body: JSON.stringify({
            idempotencyKey: `nd-${ndTarget.id}-${Date.now()}`,
            amount: Number(ndAmount),
            concept: ndConcept,
            chargeCurrentAccount: ndChargeAccount,
          }),
        },
      );
      setNdTarget(null);
      setNdAmount("");
      await loadDocs();
      setPrintDoc(nd);
    } catch (err) {
      setActionError(
        err instanceof ApiError
          ? err.message
          : "Error emitiendo Nota de Débito.",
      );
    }
  };

  const handleConvertBudget = async () => {
    if (!convertTarget) return;
    setActionError(null);
    try {
      const converted = await apiFetch<DocumentRecord>(
        `/sales/from-budget/${convertTarget.id}`,
        {
          method: "POST",
          body: JSON.stringify({
            idempotencyKey: `conv-${convertTarget.id}-${Date.now()}`,
            documentMode: convertMode,
            payments: [
              {
                method: convertPayment,
                amount: Number(convertTarget.totalAmount),
              },
            ],
          }),
        },
      );
      setConvertTarget(null);
      await loadDocs();
      setPrintDoc(converted);
    } catch (err) {
      setActionError(
        err instanceof ApiError
          ? err.message
          : "Error convirtiendo presupuesto.",
      );
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">
          Historial de Comprobantes
        </h1>
        <p className="text-sm text-zinc-500">
          Facturas ARCA, Remitos, Presupuestos y Notas de Crédito/Débito.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2.5 rounded-xl border border-zinc-200 bg-white p-3 sm:gap-3">
        <div className="relative w-full min-w-0 sm:min-w-[220px] sm:flex-1">
          <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-zinc-400" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Buscar por cliente, número o CAE..."
            className="w-full rounded-lg border border-zinc-300 py-2 pr-3 pl-9 text-sm outline-none focus:border-zinc-900"
          />
        </div>

        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value as DocumentType | "")}
          className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs sm:w-auto"
        >
          <option value="">Todos los tipos</option>
          <option value="FACTURA_A">Factura A</option>
          <option value="FACTURA_B">Factura B</option>
          <option value="FACTURA_C">Factura C</option>
          <option value="REMITO">Remito</option>
          <option value="PRESUPUESTO">Presupuesto</option>
          <option value="NOTA_CREDITO_A">NC A</option>
          <option value="NOTA_CREDITO_B">NC B</option>
          <option value="NOTA_CREDITO_C">NC C</option>
          <option value="NOTA_CREDITO_INTERNA">NC Interna</option>
          <option value="NOTA_DEBITO_A">ND A</option>
          <option value="NOTA_DEBITO_B">ND B</option>
          <option value="NOTA_DEBITO_C">ND C</option>
          <option value="NOTA_DEBITO_INTERNA">ND Interna</option>
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs sm:w-auto"
        >
          <option value="">Todos los estados</option>
          <option value="AUTORIZADO">Autorizado ARCA</option>
          <option value="PENDIENTE_ARCA">Pendiente ARCA</option>
          <option value="RECHAZADO_ARCA">Rechazado ARCA</option>
          <option value="EMITIDO">Emitido</option>
          <option value="CONVERTIDO">Convertido</option>
        </select>
      </div>

      {actionError && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700">
          {actionError}
        </div>
      )}

      {actionSuccess && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800">
          {actionSuccess}
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white">
        {/* Vista tarjetas en móvil */}
        <div className="md:hidden">
          {loading ? (
            <p className="p-6 text-center text-sm text-zinc-500">
              Cargando comprobantes...
            </p>
          ) : docs.length === 0 ? (
            <p className="p-6 text-center text-sm text-zinc-500">
              No hay comprobantes registrados.
            </p>
          ) : (
            <div className="divide-y divide-zinc-200">
              {docs.map((doc) => {
                const formattedNum =
                  doc.number !== null
                    ? `${String(doc.pointOfSale).padStart(4, "0")}-${String(doc.number).padStart(8, "0")}`
                    : "Pendiente";
                const canCreditNote =
                  (doc.type.startsWith("FACTURA_") &&
                    doc.status === "AUTORIZADO") ||
                  (doc.type === "REMITO" && doc.status === "EMITIDO");
                const isInCurrentAccount = (doc.payments ?? []).some(
                  (p) => p.method === "CUENTA_CORRIENTE",
                );
                const canSendToCurrentAccount =
                  !isInCurrentAccount &&
                  ((doc.type.startsWith("FACTURA_") &&
                    (doc.status === "AUTORIZADO" ||
                      doc.status === "PENDIENTE_ARCA")) ||
                    (doc.type === "REMITO" && doc.status === "EMITIDO"));

                return (
                  <div key={doc.id} className="space-y-2.5 p-3.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-bold uppercase text-zinc-900">
                          {doc.type.replace(/_/g, " ")}
                        </p>
                        <p className="font-mono text-xs text-zinc-600">
                          {formattedNum}
                        </p>
                        <p className="mt-0.5 text-xs text-zinc-500">
                          {formatDateTime(doc.issueDate)}
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="text-base font-extrabold text-zinc-950">
                          {formatARS(doc.totalAmount)}
                        </p>
                        <div className="mt-1 flex flex-wrap justify-end gap-1">
                          <span
                            className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium ${STATUS_BADGE[doc.status]}`}
                          >
                            {doc.status.replace(/_/g, " ")}
                          </span>
                          {isInCurrentAccount && (
                            <span className="inline-flex rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900">
                              Cta. Cte.
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="text-xs text-zinc-700">
                      <p className="font-medium text-zinc-900">
                        {doc.customerName}
                      </p>
                      {doc.arcaAuth?.cae && (
                        <p className="font-mono text-[11px] text-zinc-500">
                          CAE: {doc.arcaAuth.cae}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() => void handleOpenPrint(doc.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-zinc-800 hover:bg-zinc-100"
                      >
                        <Printer className="h-3.5 w-3.5" />
                        Ver / Imprimir
                      </button>

                      {(doc.status === "PENDIENTE_ARCA" ||
                        doc.status === "RECHAZADO_ARCA") && (
                        <button
                          type="button"
                          onClick={() => void handleRetryArca(doc.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-amber-400 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-800"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                          Reintentar
                        </button>
                      )}

                      {doc.type === "PRESUPUESTO" &&
                        doc.status === "EMITIDO" && (
                          <button
                            type="button"
                            onClick={() => setConvertTarget(doc)}
                            className="inline-flex items-center gap-1 rounded-lg border border-emerald-400 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-800"
                          >
                            <FileCheck className="h-3.5 w-3.5" />
                            Convertir
                          </button>
                        )}

                      {canSendToCurrentAccount && (
                        <button
                          type="button"
                          onClick={() => openSendToCurrentAccount(doc)}
                          className="inline-flex items-center gap-1 rounded-lg border border-amber-400 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-800"
                        >
                          <Wallet className="h-3.5 w-3.5" />
                          A Cta. Cte.
                        </button>
                      )}

                      {canCreditNote && (
                        <>
                          <button
                            type="button"
                            onClick={() => setNcTarget(doc)}
                            className="inline-flex items-center gap-1 rounded-lg border border-red-300 bg-red-50 px-2.5 py-1.5 text-xs font-semibold text-red-700"
                          >
                            <FileMinus className="h-3.5 w-3.5" />
                            NC
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setNdTarget(doc);
                              setNdAmount("");
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-blue-300 bg-blue-50 px-2.5 py-1.5 text-xs font-semibold text-blue-700"
                          >
                            <FilePlus className="h-3.5 w-3.5" />
                            ND
                          </button>
                        </>
                      )}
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
                <th className="px-4 py-3">Comprobante</th>
                <th className="px-4 py-3">Cliente</th>
                <th className="px-4 py-3">Estado / CAE</th>
                <th className="px-4 py-3 text-right">Total</th>
                <th className="px-4 py-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-zinc-500">
                    Cargando comprobantes...
                  </td>
                </tr>
              ) : docs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-zinc-500">
                    No hay comprobantes registrados.
                  </td>
                </tr>
              ) : (
                docs.map((doc) => {
                  const formattedNum =
                    doc.number !== null
                      ? `${String(doc.pointOfSale).padStart(4, "0")}-${String(doc.number).padStart(8, "0")}`
                      : "Pendiente";
                  const canCreditNote =
                    (doc.type.startsWith("FACTURA_") &&
                      doc.status === "AUTORIZADO") ||
                    (doc.type === "REMITO" && doc.status === "EMITIDO");
                  const isInCurrentAccount = (doc.payments ?? []).some(
                    (p) => p.method === "CUENTA_CORRIENTE",
                  );
                  const canSendToCurrentAccount =
                    !isInCurrentAccount &&
                    ((doc.type.startsWith("FACTURA_") &&
                      (doc.status === "AUTORIZADO" ||
                        doc.status === "PENDIENTE_ARCA")) ||
                      (doc.type === "REMITO" && doc.status === "EMITIDO"));

                  return (
                    <tr key={doc.id} className="hover:bg-zinc-50">
                      <td className="px-4 py-3 text-xs text-zinc-500">
                        {formatDateTime(doc.issueDate)}
                      </td>
                      <td className="px-4 py-3">
                        <p className="text-xs font-semibold text-zinc-900">
                          {doc.type.replace(/_/g, " ")}
                        </p>
                        <p className="font-mono text-xs text-zinc-500">
                          {formattedNum}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-zinc-800">
                        {doc.customerName}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-1">
                          <span
                            className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium ${STATUS_BADGE[doc.status]}`}
                          >
                            {doc.status.replace(/_/g, " ")}
                          </span>
                          {isInCurrentAccount && (
                            <span className="inline-flex rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900">
                              Cta. Cte.
                            </span>
                          )}
                        </div>
                        {doc.arcaAuth?.cae && (
                          <p className="mt-0.5 font-mono text-[10px] text-zinc-500">
                            CAE: {doc.arcaAuth.cae}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-zinc-900">
                        {formatARS(doc.totalAmount)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            title="Ver / Imprimir Ticket o A4"
                            onClick={() => void handleOpenPrint(doc.id)}
                            className="rounded-lg p-1.5 text-zinc-600 hover:bg-zinc-100"
                          >
                            <Printer className="h-4 w-4" />
                          </button>

                          {(doc.status === "PENDIENTE_ARCA" ||
                            doc.status === "RECHAZADO_ARCA") && (
                            <button
                              type="button"
                              title="Reintentar autorización en ARCA"
                              onClick={() => void handleRetryArca(doc.id)}
                              className="rounded-lg p-1.5 text-amber-700 hover:bg-amber-50"
                            >
                              <RefreshCw className="h-4 w-4" />
                            </button>
                          )}

                          {doc.type === "PRESUPUESTO" &&
                            doc.status === "EMITIDO" && (
                              <button
                                type="button"
                                title="Convertir presupuesto en venta"
                                onClick={() => setConvertTarget(doc)}
                                className="rounded-lg p-1.5 text-emerald-700 hover:bg-emerald-50"
                              >
                                <FileCheck className="h-4 w-4" />
                              </button>
                            )}

                          {canSendToCurrentAccount && (
                            <button
                              type="button"
                              title="Enviar a Cuenta Corriente (si el cliente no abonó en el momento)"
                              onClick={() => openSendToCurrentAccount(doc)}
                              className="rounded-lg p-1.5 text-amber-700 hover:bg-amber-50"
                            >
                              <Wallet className="h-4 w-4" />
                            </button>
                          )}

                          {canCreditNote && (
                            <>
                              <button
                                type="button"
                                title="Emitir Nota de Crédito"
                                onClick={() => setNcTarget(doc)}
                                className="rounded-lg p-1.5 text-red-600 hover:bg-red-50"
                              >
                                <FileMinus className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                title="Emitir Nota de Débito"
                                onClick={() => {
                                  setNdTarget(doc);
                                  setNdAmount("");
                                }}
                                className="rounded-lg p-1.5 text-blue-600 hover:bg-blue-50"
                              >
                                <FilePlus className="h-4 w-4" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {printDoc && (
        <DocumentPrintModal
          document={printDoc}
          onClose={() => setPrintDoc(null)}
        />
      )}

      {ncTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-3 sm:p-4">
          <div className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-2xl border border-zinc-200 bg-white p-4 shadow-xl sm:p-6">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-semibold text-zinc-900">
                Emitir Nota de Crédito
              </h2>
              <button
                type="button"
                onClick={() => setNcTarget(null)}
                className="rounded p-1 text-zinc-500 hover:bg-zinc-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mb-3 text-xs text-zinc-600">
              Se emitirá Nota de Crédito total por{" "}
              <strong>{formatARS(ncTarget.totalAmount)}</strong> vinculada a{" "}
              {ncTarget.type.replace(/_/g, " ")} (#{ncTarget.number}).
            </p>
            <div className="space-y-3">
              <label className="flex items-center gap-2 text-xs text-zinc-700">
                <input
                  type="checkbox"
                  checked={ncRestock}
                  onChange={(e) => setNcRestock(e.target.checked)}
                />
                Reingresar mercadería al stock (devolución física)
              </label>
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-700">
                  Motivo
                </label>
                <input
                  value={ncReason}
                  onChange={(e) => setNcReason(e.target.value)}
                  className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setNcTarget(null)}
                  className="rounded-lg border border-zinc-300 px-4 py-2 text-xs font-medium text-zinc-700"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => void handleEmitCreditNote()}
                  className="rounded-lg bg-red-600 px-4 py-2 text-xs font-medium text-white hover:bg-red-700"
                >
                  Confirmar Nota de Crédito
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {ndTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-3 sm:p-4">
          <div className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-2xl border border-zinc-200 bg-white p-4 shadow-xl sm:p-6">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-semibold text-zinc-900">
                Emitir Nota de Débito
              </h2>
              <button
                type="button"
                onClick={() => setNdTarget(null)}
                className="rounded p-1 text-zinc-500 hover:bg-zinc-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mb-3 text-xs text-zinc-600">
              Vinculada a {ndTarget.type.replace(/_/g, " ")} (#{ndTarget.number}) ·{" "}
              <strong>{ndTarget.customerName}</strong>
            </p>
            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-700">
                  Importe (ARS) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={ndAmount}
                  onChange={(e) => setNdAmount(e.target.value)}
                  className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm font-semibold"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-700">
                  Concepto *
                </label>
                <input
                  required
                  value={ndConcept}
                  onChange={(e) => setNdConcept(e.target.value)}
                  className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                />
              </div>
              <label className="flex items-center gap-2 text-xs text-zinc-700">
                <input
                  type="checkbox"
                  checked={ndChargeAccount}
                  onChange={(e) => setNdChargeAccount(e.target.checked)}
                />
                Cargar el monto en la cuenta corriente del cliente
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setNdTarget(null)}
                  className="rounded-lg border border-zinc-300 px-4 py-2 text-xs font-medium text-zinc-700"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={!ndAmount || Number(ndAmount) <= 0 || !ndConcept.trim()}
                  onClick={() => void handleEmitDebitNote()}
                  className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-40"
                >
                  Confirmar Nota de Débito
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {ccTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-3 sm:p-4">
          <div className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-2xl border border-zinc-200 bg-white p-4 shadow-xl sm:p-6">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-semibold text-zinc-900">
                Enviar Comprobante a Cuenta Corriente
              </h2>
              <button
                type="button"
                onClick={() => setCcTarget(null)}
                className="rounded p-1 text-zinc-500 hover:bg-zinc-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mb-3 text-xs text-zinc-600">
              {ccTarget.type.replace(/_/g, " ")} · Total:{" "}
              <strong>{formatARS(ccTarget.totalAmount)}</strong>
              <br />
              Se cambiará el medio de pago a <strong>Cuenta Corriente</strong> y
              se sumará este importe a la deuda del cliente.
            </p>
            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-700">
                  Cliente de Cuenta Corriente *
                </label>
                <select
                  value={ccCustomerId}
                  onChange={(e) => setCcCustomerId(e.target.value)}
                  className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="">— Seleccioná un cliente nominado —</option>
                  {namedCustomers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.businessName}
                      {c.docNumber ? ` (${formatCuit(c.docNumber)})` : ""} ·
                      Saldo: {formatARS(c.currentBalance)}
                    </option>
                  ))}
                </select>
                {namedCustomers.length === 0 && (
                  <p className="mt-1 text-xs text-amber-700">
                    No tenés clientes nominados cargados. Creá uno primero en la
                    sección Clientes.
                  </p>
                )}
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-700">
                  Observación (opcional)
                </label>
                <input
                  value={ccNotes}
                  onChange={(e) => setCcNotes(e.target.value)}
                  placeholder="Ej: Retira mercadería, abona a fin de mes"
                  className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCcTarget(null)}
                  className="rounded-lg border border-zinc-300 px-4 py-2 text-xs font-medium text-zinc-700"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={!ccCustomerId || ccSaving}
                  onClick={() => void handleSendToCurrentAccount()}
                  className="rounded-lg bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-40"
                >
                  {ccSaving ? "Enviando..." : "Confirmar y enviar a Cta. Cte."}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {convertTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-3 sm:p-4">
          <div className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-2xl border border-zinc-200 bg-white p-4 shadow-xl sm:p-6">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-semibold text-zinc-900">
                Convertir Presupuesto a Venta
              </h2>
              <button
                type="button"
                onClick={() => setConvertTarget(null)}
                className="rounded p-1 text-zinc-500 hover:bg-zinc-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mb-3 text-xs text-zinc-600">
              Cliente: <strong>{convertTarget.customerName}</strong> · Total:{" "}
              <strong>{formatARS(convertTarget.totalAmount)}</strong>
            </p>
            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-700">
                  Comprobante a emitir
                </label>
                <select
                  value={convertMode}
                  onChange={(e) =>
                    setConvertMode(
                      e.target.value as "FACTURA_ARCA" | "REMITO",
                    )
                  }
                  className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="FACTURA_ARCA">Factura ARCA</option>
                  <option value="REMITO">Remito</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-700">
                  Medio de pago
                </label>
                <select
                  value={convertPayment}
                  onChange={(e) =>
                    setConvertPayment(e.target.value as PaymentMethod)
                  }
                  className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="EFECTIVO">Efectivo</option>
                  <option value="TRANSFERENCIA">Transferencia</option>
                  <option value="TARJETA_DEBITO">Tarjeta Débito</option>
                  <option value="TARJETA_CREDITO">Tarjeta Crédito</option>
                  <option value="CUENTA_CORRIENTE">Cuenta Corriente</option>
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setConvertTarget(null)}
                  className="rounded-lg border border-zinc-300 px-4 py-2 text-xs font-medium text-zinc-700"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => void handleConvertBudget()}
                  className="rounded-lg bg-zinc-900 px-4 py-2 text-xs font-medium text-white hover:bg-zinc-800"
                >
                  Convertir y emitir
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
