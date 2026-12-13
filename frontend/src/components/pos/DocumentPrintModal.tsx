"use client";

import { useEffect, useState } from "react";
import { Download, Printer, Receipt, X } from "lucide-react";
import { apiFetch, apiOpenPdfInNewTab } from "@/lib/api-client";
import {
  formatARS,
  formatCuit,
  formatDate,
  formatDateTime,
} from "@/lib/formatters";
import type { DocumentRecord } from "@/types/api";

interface Props {
  document: DocumentRecord;
  onClose: () => void;
}

interface PrintableResponse {
  emitter: {
    cuit: string;
    businessName: string;
    tradeName: string | null;
    ivaCondition: string;
    fiscalAddress: string;
  };
  document: DocumentRecord;
  qrDataUrl: string | null;
}

export function DocumentPrintModal({ document, onClose }: Props) {
  const [format, setFormat] = useState<"TICKET" | "A4">("TICKET");
  const [printable, setPrintable] = useState<PrintableResponse | null>(null);
  const [downloading, setDownloading] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    apiFetch<PrintableResponse>(`/documents/${document.id}/printable`)
      .then((res) => {
        if (active) setPrintable(res);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [document.id]);

  const docData = printable?.document ?? document;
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

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 print:static print:bg-white print:p-0">
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col rounded-2xl border border-zinc-200 bg-white shadow-xl print:max-h-none print:border-0 print:shadow-none">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 px-5 py-3 print:hidden">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setFormat("TICKET")}
              className={`rounded-lg px-2.5 py-1.5 text-xs font-medium ${
                format === "TICKET"
                  ? "bg-zinc-900 text-white"
                  : "bg-zinc-100 text-zinc-700"
              }`}
            >
              Vista Ticket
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
            <button
              type="button"
              disabled={downloading !== null}
              onClick={() => void openPdf("a4")}
              className="inline-flex items-center gap-1 rounded-lg border border-zinc-300 px-2.5 py-1.5 text-xs font-medium text-zinc-800 hover:bg-zinc-50 disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              {downloading === "a4" ? "Generando..." : "PDF A4"}
            </button>
            <button
              type="button"
              disabled={downloading !== null}
              onClick={() => void openPdf("t80")}
              className="inline-flex items-center gap-1 rounded-lg border border-zinc-300 px-2.5 py-1.5 text-xs font-medium text-zinc-800 hover:bg-zinc-50 disabled:opacity-50"
            >
              <Receipt className="h-3.5 w-3.5" />
              {downloading === "t80" ? "..." : "Ticket 80mm"}
            </button>
            <button
              type="button"
              disabled={downloading !== null}
              onClick={() => void openPdf("t58")}
              className="inline-flex items-center gap-1 rounded-lg border border-zinc-300 px-2.5 py-1.5 text-xs font-medium text-zinc-800 hover:bg-zinc-50 disabled:opacity-50"
            >
              {downloading === "t58" ? "..." : "58mm"}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1 rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-800"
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

        <div className="overflow-y-auto p-6 print:overflow-visible print:p-0">
          <div
            className={`mx-auto rounded-lg border border-zinc-200 bg-white p-5 print:border-0 ${
              format === "TICKET" ? "max-w-[330px] text-xs" : "max-w-2xl text-sm"
            }`}
          >
            <div className="border-b border-dashed border-zinc-300 pb-3 text-center">
              {printable?.emitter && (
                <div className="mb-2">
                  <p className="text-sm font-bold text-zinc-950">
                    {printable.emitter.tradeName ||
                      printable.emitter.businessName}
                  </p>
                  <p className="text-[11px] text-zinc-500">
                    CUIT: {formatCuit(printable.emitter.cuit)} ·{" "}
                    {printable.emitter.ivaCondition.replace(/_/g, " ")}
                  </p>
                </div>
              )}
              <p className="font-bold uppercase tracking-wide text-zinc-900">
                {docData.type.replace(/_/g, " ")}
              </p>
              <p className="mt-0.5 font-mono font-semibold text-zinc-800">
                N° {docNumberFormatted}
              </p>
              <p className="mt-0.5 text-[11px] text-zinc-500">
                Fecha: {formatDateTime(docData.issueDate)}
              </p>
            </div>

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
              {docData.customerAddress && (
                <p className="text-zinc-500">{docData.customerAddress}</p>
              )}
            </div>

            <div className="border-b border-dashed border-zinc-300 py-3">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-zinc-200 text-zinc-500">
                    <th className="pb-1">Detalle</th>
                    <th className="pb-1 text-right">Cant</th>
                    <th className="pb-1 text-right">Importe</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {(docData.items ?? []).map((item) => (
                    <tr key={item.id}>
                      <td className="py-1.5 pr-2">
                        <p className="font-medium text-zinc-900">
                          {item.nameSnapshot}
                        </p>
                        <p className="text-[10px] text-zinc-400">
                          {item.skuSnapshot} · {formatARS(item.unitPrice)} c/u
                        </p>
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
              {Number(docData.ivaTotal) > 0 && (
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
              <div className="flex justify-between pt-1 text-base font-bold text-zinc-950">
                <span>TOTAL</span>
                <span>{formatARS(docData.totalAmount)}</span>
              </div>
              {docData.payments.length > 0 && (
                <p className="pt-1 text-[11px] text-zinc-500">
                  Pago:{" "}
                  {docData.payments
                    .map(
                      (p) =>
                        `${p.method.replace(/_/g, " ")} (${formatARS(p.amount)})`,
                    )
                    .join(" + ")}
                </p>
              )}
            </div>

            {docData.arcaAuth && (
              <div className="mt-2 rounded-lg border border-zinc-200 bg-zinc-50 p-3 text-[11px]">
                {docData.arcaAuth.cae ? (
                  <div className="flex items-center gap-3">
                    {printable?.qrDataUrl && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={printable.qrDataUrl}
                        alt="Código QR oficial ARCA"
                        className="h-24 w-24 shrink-0 rounded border border-zinc-200 bg-white p-1"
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
                      <p className="text-[10px] text-zinc-500">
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
          </div>
        </div>
      </div>
    </div>
  );
}
