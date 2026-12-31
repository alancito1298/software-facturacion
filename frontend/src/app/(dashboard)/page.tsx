"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Package,
  Receipt,
  ShieldCheck,
} from "lucide-react";
import { apiFetch } from "@/lib/api-client";
import { formatARS, formatDate } from "@/lib/formatters";
import type { DashboardSummary } from "@/types/api";

export default function DashboardHomePage() {
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    apiFetch<DashboardSummary>("/dashboard/summary")
      .then((data) => {
        if (active) setSummary(data);
      })
      .catch((err: unknown) => {
        if (active) {
          setError(
            err instanceof Error ? err.message : "Error cargando resumen",
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return <p className="text-sm text-zinc-500">Cargando resumen...</p>;
  }

  if (error || !summary) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
        {error ?? "No se pudo cargar el resumen."}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-5 sm:space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight text-zinc-900 sm:text-2xl">
            Resumen del día
          </h1>
          <p className="text-sm text-zinc-500">
            Estado general del inventario, ventas y conexión con ARCA.
          </p>
        </div>
        <Link
          href="/pos"
          className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-zinc-800 sm:w-auto sm:py-2"
        >
          Abrir Punto de Venta
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>

      {summary.arca.certAlertLevel && summary.arca.certAlertLevel !== "NONE" && (
        <div
          className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${
            summary.arca.certAlertLevel === "EXPIRED" ||
            summary.arca.certAlertLevel === "CRITICAL_7D"
              ? "border-red-300 bg-red-50 text-red-800"
              : "border-amber-300 bg-amber-50 text-amber-900"
          }`}
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>
              {summary.arca.certAlertLevel === "EXPIRED"
                ? "El certificado digital ARCA está VENCIDO. Renovalo para seguir emitiendo comprobantes fiscales."
                : `El certificado digital ARCA vence en ${summary.arca.certDaysRemaining} días (${
                    summary.arca.certExpiresAt
                      ? formatDate(summary.arca.certExpiresAt)
                      : ""
                  }).`}
            </span>
          </div>
          <Link
            href="/configuracion"
            className="text-xs font-semibold underline"
          >
            Ir a Configuración
          </Link>
        </div>
      )}

      {summary.pendingArcaCount > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>
              Hay <strong>{summary.pendingArcaCount}</strong> comprobante(s) en
              estado <strong>PENDIENTE_ARCA</strong> esperando reintento.
            </span>
          </div>
          <Link
            href="/comprobantes"
            className="text-xs font-semibold underline"
          >
            Reintentar ahora
          </Link>
        </div>
      )}

      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 sm:gap-5 xl:grid-cols-4">
        <div className="rounded-xl border border-zinc-200 bg-white p-4 sm:p-5">
          <div className="flex items-center justify-between text-zinc-600">
            <span className="text-xs font-bold uppercase">
              Productos activos
            </span>
            <Package className="h-5 w-5 shrink-0" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-zinc-950 sm:text-3xl">
            {summary.totalActiveProducts}
          </p>
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-4 sm:p-5">
          <div className="flex items-center justify-between text-zinc-600">
            <span className="text-xs font-bold uppercase">Stock bajo</span>
            <AlertTriangle
              className={`h-5 w-5 shrink-0 ${summary.lowStockCount > 0 ? "text-amber-600" : ""}`}
            />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-zinc-950 sm:text-3xl">
            {summary.lowStockCount}
          </p>
          <p className="mt-1 text-xs font-medium text-zinc-600">
            Artículos en o debajo del mínimo
          </p>
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-4 sm:p-5">
          <div className="flex items-center justify-between text-zinc-600">
            <span className="text-xs font-bold uppercase">Ventas de hoy</span>
            <Receipt className="h-5 w-5 shrink-0" />
          </div>
          <p className="mt-2 break-words text-xl font-extrabold text-zinc-950 sm:text-2xl">
            {formatARS(summary.todaySalesTotal)}
          </p>
          <p className="mt-1 text-xs font-medium text-zinc-600">
            {summary.todaySalesCount} comprobantes emitidos
          </p>
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-4 sm:p-5">
          <div className="flex items-center justify-between text-zinc-600">
            <span className="text-xs font-bold uppercase">Estado ARCA</span>
            <ShieldCheck className="h-5 w-5 shrink-0 text-emerald-700" />
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-zinc-900 px-3 py-1 text-xs font-bold text-white">
              {summary.arca.environment}
            </span>
            <span className="text-sm font-bold text-zinc-800">
              PV {String(summary.arca.pointOfSale).padStart(4, "0")}
            </span>
          </div>
          <p className="mt-1.5 text-xs font-medium text-zinc-600">
            {summary.arca.certExpiresAt
              ? `Vence cert: ${formatDate(summary.arca.certExpiresAt)}`
              : "Certificado sin cargar (modo simulado)"}
          </p>
        </div>
      </div>

      <section className="overflow-hidden rounded-xl border border-zinc-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 px-4 py-3.5 sm:px-5 sm:py-4">
          <div>
            <h2 className="text-sm font-semibold text-zinc-900">
              Alertas de stock mínimo
            </h2>
            <p className="text-xs text-zinc-500">
              Artículos prioritarios para reposición
            </p>
          </div>
          <Link
            href="/productos?lowStock=1"
            className="text-xs font-medium text-zinc-700 hover:text-zinc-950"
          >
            Ver todos
          </Link>
        </div>

        {summary.lowStockTopAlerts.length === 0 ? (
          <div className="p-6 text-center text-sm text-zinc-500 sm:p-8">
            No hay artículos con stock por debajo del mínimo configurado.
          </div>
        ) : (
          <>
            {/* Vista tarjetas en móvil */}
            <div className="divide-y divide-zinc-200 md:hidden">
              {summary.lowStockTopAlerts.map((item) => (
                <div
                  key={item.id}
                  className="flex items-start justify-between gap-3 p-4"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-zinc-900">{item.name}</p>
                    <p className="mt-0.5 font-mono text-xs text-zinc-500">
                      {item.sku} · {item.category?.name ?? "Sin rubro"}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="font-bold text-red-600">
                      {item.currentStock} u.
                    </p>
                    <p className="text-xs text-zinc-500">
                      Mín: {item.minStock}
                    </p>
                  </div>
                </div>
              ))}
            </div>

            {/* Vista tabla en tablet/escritorio */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-zinc-200 bg-zinc-50 text-xs uppercase text-zinc-500">
                  <tr>
                    <th className="px-5 py-3">SKU</th>
                    <th className="px-5 py-3">Producto</th>
                    <th className="px-5 py-3">Rubro</th>
                    <th className="px-5 py-3 text-right">Stock actual</th>
                    <th className="px-5 py-3 text-right">Mínimo</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {summary.lowStockTopAlerts.map((item) => (
                    <tr key={item.id} className="hover:bg-zinc-50">
                      <td className="whitespace-nowrap px-5 py-3 font-mono text-xs text-zinc-600">
                        {item.sku}
                      </td>
                      <td className="px-5 py-3 font-medium text-zinc-900">
                        {item.name}
                      </td>
                      <td className="px-5 py-3 text-zinc-500">
                        {item.category?.name ?? "—"}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3 text-right font-semibold text-red-600">
                        {item.currentStock}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3 text-right text-zinc-600">
                        {item.minStock}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
