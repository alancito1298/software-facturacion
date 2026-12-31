"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  AlertTriangle,
  Download,
  Printer,
  Receipt,
  RefreshCw,
  ShieldAlert,
  X,
} from "lucide-react";
import { apiFetch, ApiError, apiOpenPdfInNewTab } from "@/lib/api-client";
import {
  formatARS,
  formatCuit,
  formatDate,
  formatDateTime,
} from "@/lib/formatters";
import type { DocumentRecord, DocumentTemplate } from "@/types/api";

interface Props {
  document: DocumentRecord;
  autoPrint?: boolean;
  onClose: () => void;
}

interface PrintableResponse {
  emitter: {
    cuit: string;
    businessName: string;
    tradeName: string | null;
    ivaCondition: string;
    grossIncomeNumber?: string | null;
    activityStartDate?: string | null;
    fiscalAddress: string;
  };
  document: DocumentRecord;
  template?: DocumentTemplate | null;
  qrDataUrl: string | null;
}

function getDocumentHeaderMeta(type: string) {
  if (type.endsWith("_A")) {
    return {
      letter: "A",
      code: type.includes("CREDITO")
        ? "COD. 03"
        : type.includes("DEBITO")
          ? "COD. 02"
          : "COD. 01",
    };
  }
  if (type.endsWith("_B")) {
    return {
      letter: "B",
      code: type.includes("CREDITO")
        ? "COD. 08"
        : type.includes("DEBITO")
          ? "COD. 07"
          : "COD. 06",
    };
  }
  if (type.endsWith("_C")) {
    return {
      letter: "C",
      code: type.includes("CREDITO")
        ? "COD. 13"
        : type.includes("DEBITO")
          ? "COD. 12"
          : "COD. 11",
    };
  }
  if (type === "REMITO") return { letter: "R", code: "INTERNO" };
  if (type === "PRESUPUESTO") return { letter: "P", code: "INTERNO" };
  return { letter: "X", code: "INTERNO" };
}

type PrintFormat = "TICKET_58" | "TICKET_80" | "A4";

export function DocumentPrintModal({
  document,
  autoPrint = false,
  onClose,
}: Props) {
  const [format, setFormat] = useState<PrintFormat>("TICKET_80");
  const [printable, setPrintable] = useState<PrintableResponse | null>(null);
  const [downloading, setDownloading] = useState<string | null>(null);
  const [retryingArca, setRetryingArca] = useState(false);
  const [retryFeedback, setRetryFeedback] = useState<string | null>(null);
  const [ticketHeightMm, setTicketHeightMm] = useState<number>(220);
  const hasAutoPrintedRef = useRef(false);
  const contentRef = useRef<HTMLDivElement>(null);

  const measureTicketHeightMm = useCallback(() => {
    const el = contentRef.current;
    if (!el) return 220;
    const heightPx = el.scrollHeight || el.getBoundingClientRect().height || 600;
    const mm = Math.max(95, Math.ceil(heightPx * 0.264583) + 12);
    setTicketHeightMm(mm);
    return mm;
  }, []);

  const applyPrintable = useCallback((res: PrintableResponse) => {
    setPrintable(res);
    if (res.template?.defaultFormat === "A4") {
      setFormat("A4");
    } else if (res.template?.defaultFormat === "TICKET_58") {
      setFormat("TICKET_58");
    } else if (res.template?.defaultFormat === "TICKET_80") {
      setFormat("TICKET_80");
    }
  }, []);

  const loadPrintable = useCallback(async () => {
    try {
      const res = await apiFetch<PrintableResponse>(
        `/documents/${document.id}/printable`,
      );
      applyPrintable(res);
    } catch {
      // ignore
    }
  }, [applyPrintable, document.id]);

  useEffect(() => {
    let active = true;
    const fetchPrintable = async () => {
      try {
        const res = await apiFetch<PrintableResponse>(
          `/documents/${document.id}/printable`,
        );
        if (!active) return;
        applyPrintable(res);
      } catch {
        // ignore
      }
    };
    void fetchPrintable();
    return () => {
      active = false;
    };
  }, [applyPrintable, document.id]);

  useEffect(() => {
    window.document.body.classList.add("print-modal-open");
    return () => {
      window.document.body.classList.remove("print-modal-open");
    };
  }, []);

  const docData = printable?.document ?? document;
  const isFiscalDocument = Boolean(docData.arcaAuth);
  const isFiscalWithoutCae = isFiscalDocument && !docData.arcaAuth?.cae;
  const isMockFiscal =
    isFiscalDocument && docData.arcaAuth?.environment === "MOCK";

  useEffect(() => {
    if (format === "A4") return;
    const timer = window.setTimeout(() => {
      measureTicketHeightMm();
    }, 80);
    return () => window.clearTimeout(timer);
  }, [format, printable, measureTicketHeightMm]);

  const handleDirectPrint = useCallback(() => {
    if (format !== "A4") {
      measureTicketHeightMm();
      window.setTimeout(() => window.print(), 60);
    } else {
      window.print();
    }
  }, [format, measureTicketHeightMm]);

  useEffect(() => {
    if (!autoPrint || !printable || isFiscalWithoutCae || hasAutoPrintedRef.current) {
      return;
    }
    hasAutoPrintedRef.current = true;
    const timer = window.setTimeout(() => {
      handleDirectPrint();
    }, 300);
    return () => window.clearTimeout(timer);
  }, [autoPrint, printable, isFiscalWithoutCae, handleDirectPrint]);

  const handleRetryArca = async () => {
    setRetryingArca(true);
    setRetryFeedback(null);
    try {
      const updated = await apiFetch<DocumentRecord>(
        `/documents/${docData.id}/retry-arca`,
        { method: "POST" },
      );
      await loadPrintable();
      if (updated.arcaAuth?.cae) {
        setRetryFeedback(
          `¡Autorizado por ARCA! CAE obtenido: ${updated.arcaAuth.cae}`,
        );
      } else {
        setRetryFeedback(
          updated.arcaAuth?.lastError ||
            "ARCA todavía no autorizó el comprobante. Revisá la configuración fiscal.",
        );
      }
    } catch (err) {
      setRetryFeedback(
        err instanceof ApiError
          ? err.message
          : "No se pudo conectar con ARCA al reintentar.",
      );
    } finally {
      setRetryingArca(false);
    }
  };
  const tpl = printable?.template;
  const primaryColor = tpl?.primaryColor || "#18181b";
  const accentColor = tpl?.accentColor || "#f59e0b";
  const showLogo = tpl?.showLogo !== false;
  const showTradeName = tpl?.showTradeName !== false;
  const showSku = tpl?.showSku !== false;
  const showUnitPrice = tpl?.showUnitPrice !== false;
  const showIvaBreakdown = tpl?.showIvaBreakdown !== false;
  const showPaymentMethods = tpl?.showPaymentMethods !== false;
  const showNotes = tpl?.showNotes !== false;
  const showCustomerAddress = tpl?.showCustomerAddress !== false;
  const showSignatureLine = Boolean(tpl?.showSignatureLine);

  const docNumberFormatted =
    docData.number !== null
      ? `${String(docData.pointOfSale).padStart(4, "0")}-${String(docData.number).padStart(8, "0")}`
      : "SIN NUMERAR (PENDIENTE ARCA)";

  const openPdf = async (kind: "a4" | "t80" | "t58") => {
    setDownloading(kind);
    try {
      const path =
        kind === "a4"
          ? `/documents/${docData.id}/pdf`
          : `/documents/${docData.id}/ticket?width=${kind === "t58" ? "58" : "80"}`;
      await apiOpenPdfInNewTab(path);
    } finally {
      setDownloading(null);
    }
  };

  const contactLine = [tpl?.phone, tpl?.email, tpl?.website]
    .filter(Boolean)
    .join(" · ");

  const dynamicPrintCss =
    format === "TICKET_58"
      ? `@media print {
          @page { size: 58mm ${ticketHeightMm}mm; margin: 0mm !important; }
          html, body { width: 58mm !important; max-width: 58mm !important; margin: 0 !important; padding: 0 !important; font-size: 10px !important; }
          #document-print-portal { width: 58mm !important; max-width: 58mm !important; margin: 0 !important; padding: 0 !important; }
          #document-print-portal .text-\\[10px\\], #document-print-portal .text-\\[11px\\] { font-size: 9.5px !important; line-height: 1.25 !important; }
        }`
      : format === "TICKET_80"
        ? `@media print {
            @page { size: 80mm ${ticketHeightMm}mm; margin: 0mm !important; }
            html, body { width: 80mm !important; max-width: 80mm !important; margin: 0 !important; padding: 0 !important; font-size: 11px !important; }
            #document-print-portal { width: 80mm !important; max-width: 80mm !important; margin: 0 !important; padding: 0 !important; }
            #document-print-portal .text-\\[10px\\], #document-print-portal .text-\\[11px\\] { font-size: 10.5px !important; line-height: 1.3 !important; }
          }`
        : `@media print {
            @page { size: A4 portrait; margin: 8mm !important; }
            html, body { width: auto !important; font-size: 12px !important; }
          }`;

  const modalContent = (
    <div
      id="document-print-portal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-2 sm:p-4 print:static print:block print:bg-white print:p-0"
    >
      <style>{dynamicPrintCss}</style>
      <div className="flex max-h-[94dvh] w-full max-w-3xl flex-col rounded-2xl border border-zinc-200 bg-white shadow-xl print:max-h-none print:max-w-none print:rounded-none print:border-0 print:shadow-none">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 px-3 py-2.5 sm:px-5 sm:py-3 print:hidden">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setFormat("TICKET_58")}
              className={`rounded-lg px-2.5 py-1.5 text-xs font-medium ${
                format === "TICKET_58"
                  ? "bg-zinc-900 text-white"
                  : "bg-zinc-100 text-zinc-700"
              }`}
            >
              Ticket 58mm
            </button>
            <button
              type="button"
              onClick={() => setFormat("TICKET_80")}
              className={`rounded-lg px-2.5 py-1.5 text-xs font-medium ${
                format === "TICKET_80"
                  ? "bg-zinc-900 text-white"
                  : "bg-zinc-100 text-zinc-700"
              }`}
            >
              Ticket 80mm
            </button>
            <button
              type="button"
              onClick={() => setFormat("A4")}
              className={`rounded-lg px-2.5 py-1.5 text-xs font-medium ${
                format === "A4"
                  ? "bg-zinc-900 text-white"
                  : "bg-zinc-100 text-zinc-700"
              }`}
            >
              Vista A4
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {isFiscalWithoutCae && (
              <button
                type="button"
                disabled={retryingArca}
                onClick={() => void handleRetryArca()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-red-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-red-800 disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${retryingArca ? "animate-spin" : ""}`}
                />
                {retryingArca ? "Conectando ARCA..." : "Reintentar ARCA"}
              </button>
            )}
            <button
              type="button"
              disabled={downloading !== null || isFiscalWithoutCae}
              title={
                isFiscalWithoutCae
                  ? "Bloqueado hasta que ARCA autorice con CAE"
                  : undefined
              }
              onClick={() => void openPdf("a4")}
              className="inline-flex items-center gap-1 rounded-lg border border-zinc-300 px-2.5 py-1.5 text-xs font-medium text-zinc-800 hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Download className="h-3.5 w-3.5" />
              {downloading === "a4" ? "Generando..." : "PDF A4"}
            </button>
            <button
              type="button"
              disabled={downloading !== null || isFiscalWithoutCae}
              title={
                isFiscalWithoutCae
                  ? "Bloqueado hasta que ARCA autorice con CAE"
                  : undefined
              }
              onClick={() => void openPdf("t80")}
              className="inline-flex items-center gap-1 rounded-lg border border-zinc-300 px-2.5 py-1.5 text-xs font-medium text-zinc-800 hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Receipt className="h-3.5 w-3.5" />
              {downloading === "t80" ? "..." : "Ticket 80mm"}
            </button>
            <button
              type="button"
              disabled={downloading !== null || isFiscalWithoutCae}
              title={
                isFiscalWithoutCae
                  ? "Bloqueado hasta que ARCA autorice con CAE"
                  : undefined
              }
              onClick={() => void openPdf("t58")}
              className="inline-flex items-center gap-1 rounded-lg border border-zinc-300 px-2.5 py-1.5 text-xs font-medium text-zinc-800 hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Receipt className="h-3.5 w-3.5" />
              {downloading === "t58" ? "..." : "58mm"}
            </button>
            <button
              type="button"
              disabled={isFiscalWithoutCae}
              title={
                isFiscalWithoutCae
                  ? "Bloqueado hasta que ARCA autorice con CAE"
                  : undefined
              }
              onClick={() => handleDirectPrint()}
              className="inline-flex items-center gap-1 rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Printer className="h-3.5 w-3.5" />
              Imprimir
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {isFiscalWithoutCae && (
          <div className="border-b-4 border-red-700 bg-red-600 px-5 py-4 text-white print:hidden">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <ShieldAlert className="mt-0.5 h-6 w-6 shrink-0" />
                <div>
                  <p className="text-sm font-extrabold uppercase tracking-wide">
                    ¡ATENCIÓN! Esta factura NO impactó en ARCA (sin CAE)
                  </p>
                  <p className="mt-1 text-xs font-medium text-red-50">
                    La impresión y descarga de PDF quedaron bloqueadas para
                    evitar entregar un comprobante no autorizado.
                  </p>
                  {docData.arcaAuth?.lastError && (
                    <p className="mt-1.5 rounded bg-red-900/60 px-2.5 py-1 font-mono text-xs text-red-100">
                      Detalle ARCA: {docData.arcaAuth.lastError}
                    </p>
                  )}
                  {retryFeedback && (
                    <p className="mt-1.5 text-xs font-bold text-amber-200">
                      {retryFeedback}
                    </p>
                  )}
                </div>
              </div>
              <button
                type="button"
                disabled={retryingArca}
                onClick={() => void handleRetryArca()}
                className="inline-flex shrink-0 items-center gap-2 rounded-xl border-2 border-white bg-white px-4 py-2 text-xs font-extrabold text-red-700 shadow hover:bg-red-50 disabled:opacity-60"
              >
                <RefreshCw
                  className={`h-4 w-4 ${retryingArca ? "animate-spin" : ""}`}
                />
                {retryingArca
                  ? "Reintentando..."
                  : "Reintentar autorización ARCA"}
              </button>
            </div>
          </div>
        )}

        {isMockFiscal && !isFiscalWithoutCae && (
          <div className="flex items-center gap-2 border-b-2 border-amber-400 bg-amber-100 px-5 py-2.5 text-xs font-bold text-amber-950 print:hidden">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" />
            <span>
              MODO SIMULADO (MOCK): este comprobante tiene un CAE ficticio y NO
              impactó en los servidores de ARCA.
            </span>
          </div>
        )}

        <div className="overflow-auto p-3 sm:p-6 print:overflow-visible print:p-0">
          <div
            ref={contentRef}
            style={{ borderColor: primaryColor }}
            className={`mx-auto overflow-hidden rounded-lg border-2 bg-white print:mx-0 print:rounded-none print:border-0 ${
              format === "TICKET_58"
                ? "max-w-[260px] text-[11px] print:w-[58mm] print:max-w-[58mm] print:text-[10px]"
                : format === "TICKET_80"
                  ? "max-w-[340px] text-xs print:w-[80mm] print:max-w-[80mm] print:text-[11px]"
                  : "min-w-[460px] max-w-2xl text-sm sm:min-w-0 print:min-w-0 print:max-w-none print:w-full"
            }`}
          >
            <div style={{ backgroundColor: accentColor }} className="h-1.5 w-full print:hidden" />

            <div
              className={
                format === "TICKET_58"
                  ? "p-4 print:p-[2mm]"
                  : format === "TICKET_80"
                    ? "p-5 print:p-[3mm]"
                    : "p-5 print:p-2"
              }
            >
              {format === "A4" ? (
                (() => {
                  const headerMeta = getDocumentHeaderMeta(docData.type);
                  return (
                    <div
                      style={{ borderColor: primaryColor }}
                      className="relative mb-4 grid grid-cols-2 rounded-md border-2"
                    >
                      <div
                        style={{ backgroundColor: primaryColor }}
                        className="absolute top-0 left-1/2 z-10 flex h-14 w-14 -translate-x-1/2 flex-col items-center justify-center rounded-b-md text-white shadow"
                      >
                        <span className="text-xl font-extrabold leading-none">
                          {headerMeta.letter}
                        </span>
                        <span className="mt-0.5 text-[9px] font-bold tracking-wide">
                          {headerMeta.code}
                        </span>
                      </div>

                      <div
                        style={{ borderColor: primaryColor }}
                        className="flex flex-col justify-between border-r p-4 pr-10"
                      >
                        <div className="flex items-start gap-3">
                          {showLogo && tpl?.logoDataUrl && (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={tpl.logoDataUrl}
                              alt="Logo"
                              className="h-14 w-14 shrink-0 rounded object-contain"
                            />
                          )}
                          <div className="min-w-0">
                            <p
                              style={{ color: primaryColor }}
                              className="text-base font-extrabold leading-snug"
                            >
                              {printable?.emitter
                                ? showTradeName
                                  ? printable.emitter.tradeName ||
                                    printable.emitter.businessName
                                  : printable.emitter.businessName
                                : "Emisor"}
                            </p>
                            {tpl?.headerSubtitle && (
                              <p className="mt-0.5 text-xs text-zinc-600">
                                {tpl.headerSubtitle}
                              </p>
                            )}
                          </div>
                        </div>

                        {printable?.emitter && (
                          <div className="mt-3 space-y-0.5 border-t border-zinc-200 pt-2 text-xs text-zinc-700">
                            <p>
                              <strong className="text-zinc-900">
                                Razón Social:
                              </strong>{" "}
                              {printable.emitter.businessName}
                            </p>
                            <p>
                              <strong className="text-zinc-900">
                                Domicilio:
                              </strong>{" "}
                              {printable.emitter.fiscalAddress || "—"}
                            </p>
                            <p>
                              <strong className="text-zinc-900">
                                Cond. IVA:
                              </strong>{" "}
                              {printable.emitter.ivaCondition.replace(/_/g, " ")}
                            </p>
                            {contactLine && (
                              <p className="pt-0.5 text-zinc-500">
                                {contactLine}
                              </p>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="flex flex-col justify-between p-4 pl-10">
                        <div>
                          <p
                            style={{ color: primaryColor }}
                            className="text-base font-extrabold uppercase leading-snug"
                          >
                            {tpl?.customTitle || docData.type.replace(/_/g, " ")}
                          </p>
                          <p className="mt-1 font-mono text-sm font-bold text-zinc-900">
                            N° {docNumberFormatted}
                          </p>
                          <p className="mt-1 text-xs text-zinc-700">
                            <strong className="text-zinc-900">
                              Fecha de Emisión:
                            </strong>{" "}
                            {formatDate(docData.issueDate)}
                          </p>
                        </div>

                        {printable?.emitter && (
                          <div className="mt-3 space-y-0.5 border-t border-zinc-200 pt-2 text-xs text-zinc-700">
                            <p>
                              <strong className="text-zinc-900">CUIT:</strong>{" "}
                              {formatCuit(printable.emitter.cuit)}
                            </p>
                            <p>
                              <strong className="text-zinc-900">
                                Ingresos Brutos:
                              </strong>{" "}
                              {printable.emitter.grossIncomeNumber || "—"}
                            </p>
                            <p>
                              <strong className="text-zinc-900">
                                Inicio de Act.:
                              </strong>{" "}
                              {printable.emitter.activityStartDate
                                ? formatDate(printable.emitter.activityStartDate)
                                : "—"}
                            </p>
                            {tpl?.validityDays ? (
                              <p
                                style={{ color: primaryColor }}
                                className="pt-0.5 font-bold"
                              >
                                Validez: {tpl.validityDays} días
                              </p>
                            ) : null}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })()
              ) : (
                <div
                  style={{ borderColor: primaryColor }}
                  className="border-b border-dashed pb-3 text-center"
                >
                  {showLogo && tpl?.logoDataUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={tpl.logoDataUrl}
                      alt="Logo"
                      className="mx-auto mb-2.5 max-h-24 w-auto max-w-[75%] object-contain grayscale contrast-150"
                    />
                  )}
                  {printable?.emitter && (
                    <div className="mb-2">
                      <p
                        style={{ color: primaryColor }}
                        className="text-base font-bold"
                      >
                        {showTradeName
                          ? printable.emitter.tradeName ||
                            printable.emitter.businessName
                          : printable.emitter.businessName}
                      </p>
                      {tpl?.headerSubtitle && (
                        <p className="text-xs text-zinc-600">
                          {tpl.headerSubtitle}
                        </p>
                      )}
                      <p className="text-xs text-zinc-500">
                        CUIT: {formatCuit(printable.emitter.cuit)} ·{" "}
                        {printable.emitter.ivaCondition.replace(/_/g, " ")}
                      </p>
                      {contactLine && (
                        <p className="text-xs text-zinc-500">{contactLine}</p>
                      )}
                    </div>
                  )}
                  <p
                    style={{ color: primaryColor }}
                    className="font-bold uppercase tracking-wide"
                  >
                    {tpl?.customTitle || docData.type.replace(/_/g, " ")}
                  </p>
                  <p className="mt-0.5 font-mono font-semibold text-zinc-800">
                    N° {docNumberFormatted}
                  </p>
                  <p className="mt-0.5 text-xs text-zinc-500">
                    Fecha: {formatDateTime(docData.issueDate)}
                  </p>
                  {tpl?.validityDays ? (
                    <p
                      style={{ color: primaryColor }}
                      className="mt-0.5 text-xs font-semibold"
                    >
                      Validez: {tpl.validityDays} días
                    </p>
                  ) : null}
                </div>
              )}

              <div className="border-b border-dashed border-zinc-300 py-3 text-xs">
                <p className="font-semibold text-zinc-900">
                  Cliente: {docData.customerName}
                </p>
                <p className="text-zinc-600">
                  {docData.customerDocType === "SIN_IDENTIFICAR"
                    ? "Consumidor Final"
                    : `${docData.customerDocType}: ${formatCuit(docData.customerDocNum)}`}
                  {" · "}
                  {docData.customerIvaCond.replace(/_/g, " ")}
                </p>
                {showCustomerAddress && docData.customerAddress && (
                  <p className="text-zinc-500">{docData.customerAddress}</p>
                )}
              </div>

              <div className="border-b border-dashed border-zinc-300 py-3">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr
                      style={{
                        backgroundColor: primaryColor,
                        color: "#ffffff",
                      }}
                    >
                      <th className="px-2 py-1.5">Detalle</th>
                      <th className="px-2 py-1.5 text-right">Cant</th>
                      <th className="px-2 py-1.5 text-right">Importe</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200">
                    {(docData.items ?? []).map((item) => (
                      <tr key={item.id}>
                        <td className="py-1.5 pr-2">
                          <p className="font-medium text-zinc-900">
                            {item.nameSnapshot}
                          </p>
                          {(showSku || showUnitPrice) && (
                            <p className="text-xs text-zinc-500">
                              {[
                                showSku ? item.skuSnapshot : null,
                                showUnitPrice
                                  ? `${formatARS(item.unitPrice)} c/u`
                                  : null,
                              ]
                                .filter(Boolean)
                                .join(" · ")}
                            </p>
                          )}
                        </td>
                        <td className="py-1.5 text-right">{item.quantity}</td>
                        <td className="py-1.5 text-right font-medium">
                          {formatARS(item.lineTotal)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="space-y-1 py-3 text-xs">
                {showIvaBreakdown && Number(docData.ivaTotal) > 0 && (
                  <>
                    <div className="flex justify-between text-zinc-600">
                      <span>Neto gravado</span>
                      <span>{formatARS(docData.subtotalNet)}</span>
                    </div>
                    <div className="flex justify-between text-zinc-600">
                      <span>IVA</span>
                      <span>{formatARS(docData.ivaTotal)}</span>
                    </div>
                  </>
                )}
                <div
                  style={{ color: primaryColor }}
                  className="flex justify-between pt-1 text-base font-bold"
                >
                  <span>TOTAL</span>
                  <span>{formatARS(docData.totalAmount)}</span>
                </div>
                {showPaymentMethods && docData.payments.length > 0 && (
                  <p className="pt-1 text-xs text-zinc-500">
                    Pago:{" "}
                    {docData.payments
                      .map(
                        (p) =>
                          `${p.method.replace(/_/g, " ")} (${formatARS(p.amount)})`,
                      )
                      .join(" + ")}
                  </p>
                )}
                {showNotes && docData.notes && (
                  <p className="pt-1 text-xs text-zinc-600">
                    Obs: {docData.notes}
                  </p>
                )}
              </div>

              {showSignatureLine && (
                <div className="mt-4 grid grid-cols-3 gap-3 pt-4 text-center text-xs text-zinc-600">
                  <div className="border-t border-zinc-500 pt-1">
                    Firma conforme
                  </div>
                  <div className="border-t border-zinc-500 pt-1">
                    Aclaración
                  </div>
                  <div className="border-t border-zinc-500 pt-1">
                    DNI / Fecha
                  </div>
                </div>
              )}

              {docData.arcaAuth && (
                <div className="mt-3 rounded-lg border border-zinc-200 bg-zinc-50 p-3 text-xs">
                  {docData.arcaAuth.cae ? (
                    <div
                      className={`flex items-center gap-3 ${
                        format === "TICKET_58" ? "flex-col text-center" : ""
                      }`}
                    >
                      {printable?.qrDataUrl && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={printable.qrDataUrl}
                          alt="Código QR oficial ARCA"
                          className={`${
                            format === "TICKET_58" ? "h-28 w-28" : "h-24 w-24"
                          } shrink-0 rounded border border-zinc-200 bg-white p-1`}
                        />
                      )}
                      <div className="space-y-1">
                        <p className="font-mono font-semibold text-zinc-900">
                          CAE: {docData.arcaAuth.cae}
                        </p>
                        {docData.arcaAuth.caeExpirationDate && (
                          <p className="text-zinc-600">
                            Vto. CAE:{" "}
                            {formatDate(docData.arcaAuth.caeExpirationDate)}
                          </p>
                        )}
                        <p className="text-xs text-zinc-500">
                          Ambiente: {docData.arcaAuth.environment}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <p className="text-amber-700">
                      Comprobante pendiente de autorización en ARCA.
                      {docData.arcaAuth.lastError
                        ? ` Detalle: ${docData.arcaAuth.lastError}`
                        : ""}
                    </p>
                  )}
                </div>
              )}

              {tpl?.termsText && (
                <p className="mt-3 text-center text-xs text-zinc-600">
                  {tpl.termsText}
                </p>
              )}
              {tpl?.footerText && (
                <p
                  style={{ color: primaryColor }}
                  className="mt-2 text-center text-xs font-bold"
                >
                  {tpl.footerText}
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  if (typeof window === "undefined") {
    return null;
  }

  return createPortal(modalContent, window.document.body);
}
