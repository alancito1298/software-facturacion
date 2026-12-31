"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Activity,
  AlertTriangle,
  Building2,
  Download,
  Package,
  Receipt,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Users,
  Wallet,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { apiFetch, ApiError } from "@/lib/api-client";
import { formatARS, formatCuit, formatDateTime } from "@/lib/formatters";
import type {
  AdminMonitorBusinessItem,
  AdminMonitorResponse,
} from "@/types/api";

type FilterMode =
  | "ALL"
  | "ARCA_ALERTS"
  | "PRODUCCION"
  | "HOMOLOGACION"
  | "MOCK"
  | "WITH_DEBT";

export default function AdminMonitorPage() {
  const router = useRouter();
  const { isAdmin, activeBusiness, switchBusiness } = useAuth();

  const [data, setData] = useState<AdminMonitorResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [filterMode, setFilterMode] = useState<FilterMode>("ALL");

  const loadMonitor = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<AdminMonitorResponse>("/businesses/monitor");
      setData(res);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "No se pudo cargar el dashboard de monitoreo.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isAdmin) return;
    void loadMonitor();
  }, [isAdmin, loadMonitor]);

  const filteredBusinesses = useMemo(() => {
    if (!data) return [];
    const q = search.trim().toLowerCase();
    return data.businesses.filter((b) => {
      if (
        q &&
        !b.name.toLowerCase().includes(q) &&
        !b.code.toLowerCase().includes(q) &&
        !(b.cuit ?? "").includes(q.replace(/\D/g, "") || q)
      ) {
        return false;
      }
      if (filterMode === "ARCA_ALERTS") {
        return (
          b.pendingArcaCount > 0 ||
          (b.arca.certDaysRemaining !== null && b.arca.certDaysRemaining <= 30)
        );
      }
      if (filterMode === "PRODUCCION") {
        return b.arca.environment === "PRODUCCION";
      }
      if (filterMode === "HOMOLOGACION") {
        return b.arca.environment === "HOMOLOGACION";
      }
      if (filterMode === "MOCK") {
        return b.arca.environment === "MOCK";
      }
      if (filterMode === "WITH_DEBT") {
        return b.totalCustomerDebt > 0;
      }
      return true;
    });
  }, [data, search, filterMode]);

  if (!isAdmin) {
    return (
      <div className="mx-auto max-w-2xl rounded-xl border-2 border-red-400 bg-red-50 p-6 text-sm font-bold text-red-900">
        El Dashboard de Monitoreo de Clientes es exclusivo para el rol{" "}
        <strong>ADMIN</strong>.
      </div>
    );
  }

  const jumpTo = (biz: AdminMonitorBusinessItem, path: string) => {
    switchBusiness(biz.id);
    router.push(path);
  };

  const exportCsv = () => {
    if (!data) return;
    const headers = [
      "Codigo",
      "Comercio",
      "CUIT",
      "Ambiente ARCA",
      "Certificado",
      "Pendientes ARCA",
      "Ventas Hoy ($)",
      "Comp Hoy",
      "Ventas Mes ($)",
      "Comp Mes",
      "Parte Diario Hoy",
      "Deuda Cta Cte ($)",
      "Deudores",
      "Productos",
      "Stock Bajo",
      "Vendedores Activos",
    ];
    const rows = filteredBusinesses.map((b) => [
      b.code,
      b.name,
      b.cuit ?? "",
      b.arca.environment,
      b.arca.hasCertificate ? "SI" : "NO",
      b.pendingArcaCount,
      b.todaySalesTotal,
      b.todaySalesCount,
      b.monthSalesTotal,
      b.monthSalesCount,
      b.dailyReportToday.status,
      b.totalCustomerDebt,
      b.debtorsCount,
      b.productsCount,
      b.lowStockCount,
      b.activeSellersCount,
    ]);
    const csv = [headers, ...rows]
      .map((line) =>
        line.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(","),
      )
      .join("\n");
    const blob = new Blob([`\uFEFF${csv}`], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `monitor-comercios-${data.todayDate}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      {/* Encabezado de acciones */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-white p-4">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-900 text-amber-400">
            <Activity className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-xl font-extrabold text-zinc-950">
              Monitoreo Global de Comercios / Clientes
            </h1>
            <p className="text-xs font-medium text-zinc-600">
              {data
                ? `Actualizado: ${formatDateTime(data.generatedAt)} · Fecha operativa: ${data.todayDate}`
                : "Consolidado en tiempo real de todos los comercios registrados"}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadMonitor()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-300 bg-white px-4 py-2 text-xs font-bold text-zinc-900 hover:bg-zinc-50 disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            Actualizar
          </button>
          <button
            type="button"
            disabled={!data}
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            <Download className="h-4 w-4" />
            Exportar CSV
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border-2 border-red-500 bg-red-50 p-4 text-sm font-bold text-red-800">
          {error}
        </div>
      )}

      {loading || !data ? (
        <div className="rounded-xl border border-zinc-200 bg-white p-10 text-center text-sm text-zinc-600">
          Cargando métricas consolidadas de todos los comercios...
        </div>
      ) : (
        <>
          {/* Alerta crítica global si hay facturas sin CAE en algún comercio */}
          {data.totals.pendingArcaCount > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 border-red-700 bg-red-600 px-5 py-3.5 text-white shadow">
              <div className="flex items-center gap-3">
                <ShieldAlert className="h-6 w-6 shrink-0" />
                <p className="text-sm font-extrabold">
                  ¡ATENCIÓN! Hay {data.totals.pendingArcaCount} comprobante(s)
                  sin CAE (PENDIENTE / RECHAZADO ARCA) entre tus comercios.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setFilterMode("ARCA_ALERTS")}
                className="rounded-lg bg-white px-3 py-1.5 text-xs font-extrabold text-red-700 hover:bg-red-50"
              >
                Filtrar comercios con alertas
              </button>
            </div>
          )}

          {/* KPIs Consolidados Globales */}
          <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-6">
            <div className="rounded-xl border border-zinc-200 bg-white p-3.5 sm:p-4">
              <div className="flex items-center justify-between gap-1 text-zinc-600">
                <span className="truncate text-xs font-bold uppercase">Comercios</span>
                <Building2 className="h-4 w-4 shrink-0" />
              </div>
              <p className="mt-2 text-2xl font-extrabold text-zinc-950 sm:text-3xl">
                {data.totals.activeBusinesses}
              </p>
              <p className="mt-1 text-xs text-zinc-600">
                {data.totals.totalActiveSellers} vendedores activos
              </p>
            </div>

            <div className="rounded-xl border border-zinc-200 bg-white p-3.5 sm:p-4">
              <div className="flex items-center justify-between gap-1 text-zinc-600">
                <span className="truncate text-xs font-bold uppercase">Ventas Hoy</span>
                <Receipt className="h-4 w-4 shrink-0 text-emerald-700" />
              </div>
              <p className="mt-2 break-words text-lg font-extrabold text-emerald-800 sm:text-2xl">
                {formatARS(data.totals.todaySalesTotal)}
              </p>
              <p className="mt-1 text-xs text-zinc-600">
                {data.totals.todaySalesCount} comprobantes hoy
              </p>
            </div>

            <div className="rounded-xl border border-zinc-200 bg-white p-3.5 sm:p-4">
              <div className="flex items-center justify-between gap-1 text-zinc-600">
                <span className="truncate text-xs font-bold uppercase">Ventas Mes</span>
                <Receipt className="h-4 w-4 shrink-0 text-slate-800" />
              </div>
              <p className="mt-2 break-words text-lg font-extrabold text-zinc-950 sm:text-2xl">
                {formatARS(data.totals.monthSalesTotal)}
              </p>
              <p className="mt-1 text-xs text-zinc-600">
                {data.totals.monthSalesCount} comprobantes del mes
              </p>
            </div>

            <div className="rounded-xl border border-zinc-200 bg-white p-3.5 sm:p-4">
              <div className="flex items-center justify-between gap-1 text-zinc-600">
                <span className="truncate text-xs font-bold uppercase">Sin CAE ARCA</span>
                <ShieldAlert
                  className={`h-4 w-4 shrink-0 ${data.totals.pendingArcaCount > 0 ? "text-red-600" : "text-emerald-600"}`}
                />
              </div>
              <p
                className={`mt-2 text-2xl font-extrabold sm:text-3xl ${
                  data.totals.pendingArcaCount > 0
                    ? "text-red-700"
                    : "text-emerald-700"
                }`}
              >
                {data.totals.pendingArcaCount}
              </p>
              <p className="mt-1 text-xs text-zinc-600">
                {data.totals.pendingArcaCount === 0
                  ? "Todo sincronizado OK"
                  : "Requieren reintento"}
              </p>
            </div>

            <div className="rounded-xl border border-zinc-200 bg-white p-3.5 sm:p-4">
              <div className="flex items-center justify-between gap-1 text-zinc-600">
                <span className="truncate text-xs font-bold uppercase">Ctas. Ctes.</span>
                <Wallet className="h-4 w-4 shrink-0 text-amber-700" />
              </div>
              <p className="mt-2 break-words text-lg font-extrabold text-zinc-950 sm:text-2xl">
                {formatARS(data.totals.totalCustomerDebt)}
              </p>
              <p className="mt-1 text-xs text-zinc-600">
                {data.totals.totalDebtorsCount} clientes con deuda
              </p>
            </div>

            <div className="rounded-xl border border-zinc-200 bg-white p-3.5 sm:p-4">
              <div className="flex items-center justify-between gap-1 text-zinc-600">
                <span className="truncate text-xs font-bold uppercase">Stock Bajo</span>
                <Package className="h-4 w-4 shrink-0 text-amber-700" />
              </div>
              <p className="mt-2 text-2xl font-extrabold text-zinc-950 sm:text-3xl">
                {data.totals.totalLowStockCount}
              </p>
              <p className="mt-1 text-xs text-zinc-600">
                Artículos en reposición
              </p>
            </div>
          </div>

          {/* Barra de búsqueda y filtros rápidos */}
          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-zinc-200 bg-white p-3.5">
            <div className="relative w-full min-w-0 sm:min-w-[240px] sm:flex-1">
              <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-zinc-500" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar comercio por nombre, código o CUIT..."
                className="w-full rounded-lg border border-zinc-300 py-2 pr-3 pl-9 text-sm"
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  ["ALL", "Todos"],
                  ["ARCA_ALERTS", "Alertas ARCA"],
                  ["PRODUCCION", "Producción"],
                  ["HOMOLOGACION", "Homologación"],
                  ["MOCK", "Mock"],
                  ["WITH_DEBT", "Con deuda Cta. Cte."],
                ] as const
              ).map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setFilterMode(mode)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-bold transition ${
                    filterMode === mode
                      ? "border-slate-900 bg-slate-900 text-amber-300"
                      : "border-zinc-300 bg-zinc-50 text-zinc-800 hover:bg-zinc-100"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Vista tarjetas en móvil y tablet */}
          <div className="space-y-3 lg:hidden">
            {filteredBusinesses.length === 0 ? (
              <div className="rounded-xl border border-zinc-200 bg-white p-6 text-center text-sm text-zinc-600">
                No hay comercios que coincidan con el filtro actual.
              </div>
            ) : (
              filteredBusinesses.map((b) => {
                const isCurrent = activeBusiness?.id === b.id;
                const certWarning =
                  b.arca.certDaysRemaining !== null &&
                  b.arca.certDaysRemaining <= 30;
                return (
                  <div
                    key={b.id}
                    className={`space-y-3 rounded-xl border bg-white p-4 ${
                      isCurrent
                        ? "border-amber-500 bg-amber-50/40"
                        : "border-zinc-200"
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-base font-extrabold text-zinc-950">
                          {b.name}
                        </p>
                        <p className="font-mono text-xs text-zinc-600">
                          {b.code}
                          {b.cuit ? ` · ${formatCuit(b.cuit)}` : ""}
                        </p>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-extrabold ${
                          b.arca.environment === "PRODUCCION"
                            ? "bg-emerald-100 text-emerald-900"
                            : b.arca.environment === "HOMOLOGACION"
                              ? "bg-amber-100 text-amber-950"
                              : "bg-zinc-200 text-zinc-800"
                        }`}
                      >
                        {b.arca.environment} · PV {b.arca.pointOfSale}
                      </span>
                    </div>

                    {(b.pendingArcaCount > 0 || certWarning) && (
                      <div className="flex flex-wrap gap-2 text-xs">
                        {b.pendingArcaCount > 0 && (
                          <span className="rounded bg-red-600 px-2 py-0.5 font-extrabold text-white">
                            {b.pendingArcaCount} SIN CAE
                          </span>
                        )}
                        {certWarning && (
                          <span className="font-bold text-red-700">
                            Cert vence en {b.arca.certDaysRemaining}d
                          </span>
                        )}
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-2 rounded-lg bg-zinc-50 p-2.5 text-xs">
                      <div>
                        <p className="text-zinc-500">Ventas hoy</p>
                        <p className="font-extrabold text-emerald-800">
                          {formatARS(b.todaySalesTotal)} ({b.todaySalesCount})
                        </p>
                      </div>
                      <div>
                        <p className="text-zinc-500">Ventas mes</p>
                        <p className="font-bold text-zinc-950">
                          {formatARS(b.monthSalesTotal)} ({b.monthSalesCount})
                        </p>
                      </div>
                      <div>
                        <p className="text-zinc-500">Deuda clientes</p>
                        <p
                          className={`font-bold ${
                            b.totalCustomerDebt > 0
                              ? "text-red-700"
                              : "text-emerald-700"
                          }`}
                        >
                          {formatARS(b.totalCustomerDebt)}
                        </p>
                      </div>
                      <div>
                        <p className="text-zinc-500">Equipo / Stock</p>
                        <p className="font-semibold text-zinc-800">
                          {b.activeSellersCount} vend. · {b.productsCount} prod.
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => jumpTo(b, "/")}
                        className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-bold text-white"
                      >
                        Entrar
                      </button>
                      <button
                        type="button"
                        onClick={() => jumpTo(b, "/parte-diario")}
                        className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs font-bold text-zinc-800"
                      >
                        Caja
                      </button>
                      <button
                        type="button"
                        onClick={() => jumpTo(b, "/clientes")}
                        className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs font-bold text-zinc-800"
                      >
                        Clientes
                      </button>
                      <button
                        type="button"
                        onClick={() => jumpTo(b, "/configuracion")}
                        className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs font-bold text-zinc-800"
                      >
                        AFIP
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Tabla detallada de monitoreo por comercio en escritorio */}
          <div className="hidden overflow-hidden rounded-xl border border-zinc-200 bg-white lg:block">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-zinc-200 bg-zinc-50 text-xs uppercase text-zinc-600">
                  <tr>
                    <th className="px-4 py-3">Comercio</th>
                    <th className="px-4 py-3">ARCA / Cert.</th>
                    <th className="px-4 py-3 text-right">Ventas Hoy</th>
                    <th className="px-4 py-3 text-right">Ventas Mes</th>
                    <th className="px-4 py-3">Parte Diario</th>
                    <th className="px-4 py-3 text-right">Deuda Clientes</th>
                    <th className="px-4 py-3 text-center">Equipo / Stock</th>
                    <th className="px-4 py-3 text-right">Accesos</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200">
                  {filteredBusinesses.length === 0 ? (
                    <tr>
                      <td
                        colSpan={8}
                        className="p-8 text-center text-sm text-zinc-600"
                      >
                        No hay comercios que coincidan con el filtro actual.
                      </td>
                    </tr>
                  ) : (
                    filteredBusinesses.map((b) => {
                      const isCurrent = activeBusiness?.id === b.id;
                      const certWarning =
                        b.arca.certDaysRemaining !== null &&
                        b.arca.certDaysRemaining <= 30;
                      return (
                        <tr
                          key={b.id}
                          className={
                            isCurrent ? "bg-amber-50/60" : "hover:bg-zinc-50"
                          }
                        >
                          <td className="px-4 py-3.5 align-top">
                            <p className="text-base font-extrabold text-zinc-950">
                              {b.name}
                            </p>
                            <p className="font-mono text-xs text-zinc-600">
                              {b.code}
                              {b.cuit ? ` · ${formatCuit(b.cuit)}` : ""}
                            </p>
                            {b.lastSaleAt && (
                              <p className="mt-0.5 text-xs text-zinc-500">
                                Últ. venta: {formatDateTime(b.lastSaleAt)}
                              </p>
                            )}
                          </td>

                          <td className="px-4 py-3.5 align-top">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-extrabold ${
                                b.arca.environment === "PRODUCCION"
                                  ? "bg-emerald-100 text-emerald-900"
                                  : b.arca.environment === "HOMOLOGACION"
                                    ? "bg-amber-100 text-amber-950"
                                    : "bg-zinc-200 text-zinc-800"
                              }`}
                            >
                              {b.arca.hasCertificate ? (
                                <ShieldCheck className="h-3.5 w-3.5" />
                              ) : (
                                <AlertTriangle className="h-3.5 w-3.5" />
                              )}
                              {b.arca.environment} · PV {b.arca.pointOfSale}
                            </span>

                            {b.pendingArcaCount > 0 && (
                              <p className="mt-1 inline-flex items-center gap-1 rounded bg-red-600 px-2 py-0.5 text-xs font-extrabold text-white">
                                {b.pendingArcaCount} SIN CAE
                              </p>
                            )}

                            {certWarning && (
                              <p className="mt-1 text-xs font-bold text-red-700">
                                Cert vence en {b.arca.certDaysRemaining}d
                              </p>
                            )}
                          </td>

                          <td className="px-4 py-3.5 text-right align-top">
                            <p className="text-base font-extrabold text-emerald-800">
                              {formatARS(b.todaySalesTotal)}
                            </p>
                            <p className="text-xs text-zinc-600">
                              {b.todaySalesCount} comp.
                            </p>
                          </td>

                          <td className="px-4 py-3.5 text-right align-top">
                            <p className="text-base font-bold text-zinc-950">
                              {formatARS(b.monthSalesTotal)}
                            </p>
                            <p className="text-xs text-zinc-600">
                              {b.monthSalesCount} comp.
                            </p>
                          </td>

                          <td className="px-4 py-3.5 align-top">
                            <span
                              className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold ${
                                b.dailyReportToday.status === "CLOSED"
                                  ? "bg-emerald-100 text-emerald-900"
                                  : b.dailyReportToday.status === "OPEN"
                                    ? "bg-amber-100 text-amber-950"
                                    : "bg-zinc-100 text-zinc-600"
                              }`}
                            >
                              {b.dailyReportToday.status === "CLOSED"
                                ? "CERRADO"
                                : b.dailyReportToday.status === "OPEN"
                                  ? "ABIERTO"
                                  : "Sin abrir"}
                            </span>
                            {b.dailyReportToday.status !== "NONE" && (
                              <p className="mt-1 text-xs font-semibold text-zinc-700">
                                Caja: {formatARS(b.dailyReportToday.expectedCash)}
                              </p>
                            )}
                          </td>

                          <td className="px-4 py-3.5 text-right align-top">
                            <p
                              className={`text-base font-bold ${
                                b.totalCustomerDebt > 0
                                  ? "text-red-700"
                                  : "text-emerald-700"
                              }`}
                            >
                              {formatARS(b.totalCustomerDebt)}
                            </p>
                            <p className="text-xs text-zinc-600">
                              {b.debtorsCount} / {b.customersCount} clientes
                            </p>
                          </td>

                          <td className="px-4 py-3.5 text-center align-top text-xs">
                            <p className="inline-flex items-center gap-1 font-bold text-zinc-900">
                              <Users className="h-3.5 w-3.5" />
                              {b.activeSellersCount} vend.
                            </p>
                            <p className="mt-0.5 text-zinc-600">
                              {b.productsCount} prod.
                              {b.lowStockCount > 0 && (
                                <span className="ml-1 font-bold text-amber-700">
                                  ({b.lowStockCount} bajo)
                                </span>
                              )}
                            </p>
                          </td>

                          <td className="px-4 py-3.5 text-right align-top">
                            <div className="flex flex-wrap justify-end gap-1">
                              <button
                                type="button"
                                onClick={() => jumpTo(b, "/")}
                                className="rounded-lg bg-slate-900 px-2.5 py-1 text-xs font-bold text-white hover:bg-slate-800"
                              >
                                Entrar
                              </button>
                              <button
                                type="button"
                                onClick={() => jumpTo(b, "/parte-diario")}
                                className="rounded-lg border border-zinc-300 bg-white px-2 py-1 text-xs font-bold text-zinc-800 hover:bg-zinc-100"
                              >
                                Caja
                              </button>
                              <button
                                type="button"
                                onClick={() => jumpTo(b, "/clientes")}
                                className="rounded-lg border border-zinc-300 bg-white px-2 py-1 text-xs font-bold text-zinc-800 hover:bg-zinc-100"
                              >
                                Clientes
                              </button>
                              <button
                                type="button"
                                onClick={() => jumpTo(b, "/configuracion")}
                                className="rounded-lg border border-zinc-300 bg-white px-2 py-1 text-xs font-bold text-zinc-800 hover:bg-zinc-100"
                              >
                                AFIP
                              </button>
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
        </>
      )}
    </div>
  );
}
