"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  AlertTriangle,
  Building2,
  ClipboardList,
  Eye,
  FileSpreadsheet,
  FileText,
  LayoutDashboard,
  LogOut,
  Package,
  Palette,
  Settings,
  Shield,
  ShoppingCart,
  Store,
  Truck,
  Users,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { apiFetch } from "@/lib/api-client";
import type { DashboardSummary } from "@/types/api";

interface NavItem {
  label: string;
  subtitle: string;
  href: string;
  icon: typeof LayoutDashboard;
  adminOnly?: boolean;
}

type TextScale = "normal" | "large" | "xlarge";

const TEXT_SCALE_KEY = "ferreteria-text-scale";

const NAV_ITEMS: NavItem[] = [
  {
    label: "Inicio",
    subtitle: "Resumen del día, alertas de stock y estado ARCA",
    href: "/",
    icon: LayoutDashboard,
  },
  {
    label: "Punto de Venta",
    subtitle: "Búsqueda rápida, carrito, cobro y emisión de comprobantes",
    href: "/pos",
    icon: ShoppingCart,
  },
  {
    label: "Productos y Stock",
    subtitle: "Catálogo, precios, categorías, proveedores y existencias",
    href: "/productos",
    icon: Package,
  },
  {
    label: "Importar Excel",
    subtitle: "Carga masiva de artículos desde Excel/CSV y aumento porcentual de precios",
    href: "/importar",
    icon: FileSpreadsheet,
  },
  {
    label: "Comprobantes",
    subtitle: "Facturas ARCA, notas de crédito/débito, remitos y presupuestos",
    href: "/comprobantes",
    icon: FileText,
  },
  {
    label: "Parte Diario",
    subtitle: "Arqueo de caja, ventas por medio de pago, gastos, cierre e historial guardado",
    href: "/parte-diario",
    icon: ClipboardList,
  },
  {
    label: "Diseño Comprobantes",
    subtitle: "Personalizá logo, colores, textos y campos de facturas, remitos y presupuestos",
    href: "/plantillas",
    icon: Palette,
  },
  {
    label: "Clientes y Cta. Cte.",
    subtitle: "Padrón de clientes, límites de crédito y cobros",
    href: "/clientes",
    icon: Users,
  },
  {
    label: "Proveedores",
    subtitle: "Listado de proveedores y datos de contacto",
    href: "/proveedores",
    icon: Truck,
  },
  {
    label: "Monitor Clientes",
    subtitle: "Dashboard consolidado en tiempo real de todos los comercios, ventas, ARCA y deudas",
    href: "/monitor",
    icon: Activity,
    adminOnly: true,
  },
  {
    label: "Comercios",
    subtitle: "Administración multi-comercio: entornos aislados por sucursal o negocio",
    href: "/comercios",
    icon: Building2,
    adminOnly: true,
  },
  {
    label: "Usuarios",
    subtitle: "Administración de operadores, claves, roles y comercio asignado",
    href: "/usuarios",
    icon: Shield,
    adminOnly: true,
  },
  {
    label: "AFIP y Config.",
    subtitle: "Perfiles fiscales, punto de venta y certificados ARCA del comercio activo",
    href: "/configuracion",
    icon: Settings,
  },
];

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { user, isAdmin, businesses, activeBusiness, switchBusiness, logout } =
    useAuth();
  const [textScale, setTextScale] = useState<TextScale>("large");
  const [pendingArcaCount, setPendingArcaCount] = useState(0);

  useEffect(() => {
    let active = true;
    apiFetch<DashboardSummary>("/dashboard/summary")
      .then((res) => {
        if (active) setPendingArcaCount(res.pendingArcaCount ?? 0);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [pathname, activeBusiness?.id]);

  const activeItem =
    NAV_ITEMS.find((item) =>
      item.href === "/" ? pathname === "/" : pathname.startsWith(item.href),
    ) ?? NAV_ITEMS[0];
  const ActiveIcon = activeItem.icon;

  useEffect(() => {
    const saved = window.localStorage.getItem(TEXT_SCALE_KEY) as TextScale | null;
    const initial: TextScale =
      saved === "normal" || saved === "large" || saved === "xlarge"
        ? saved
        : "large";
    setTextScale(initial);
    document.documentElement.dataset.textScale = initial;
  }, []);

  const applyTextScale = (next: TextScale) => {
    setTextScale(next);
    document.documentElement.dataset.textScale = next;
    window.localStorage.setItem(TEXT_SCALE_KEY, next);
  };

  return (
    <div className="flex min-h-screen bg-slate-200/80 text-zinc-950">
      <aside className="flex w-72 shrink-0 flex-col border-r-4 border-amber-400 bg-slate-950 text-white shadow-2xl print:hidden">
        <div className="flex items-center gap-3 border-b-2 border-slate-700 px-5 py-5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-400 text-slate-950 shadow">
            <Store className="h-6 w-6" />
          </div>
          <div className="leading-tight">
            <p className="text-lg font-extrabold tracking-tight text-white">
              CajaClara
            </p>
            <p className="text-xs font-medium text-amber-300">
              POS · Stock · ARCA
            </p>
          </div>
        </div>

        {/* Selector / Indicador de Comercio Activo */}
        {activeBusiness && (
          <div className="border-b-2 border-slate-800 bg-slate-900/90 px-4 py-3">
            <div className="mb-1 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-300">
              <Building2 className="h-3.5 w-3.5" />
              <span>{isAdmin ? "Comercio activo" : "Tu comercio"}</span>
            </div>
            {isAdmin && businesses.length > 0 ? (
              <select
                aria-label="Cambiar comercio activo"
                value={activeBusiness.id}
                onChange={(e) => switchBusiness(e.target.value)}
                className="w-full rounded-lg border-2 border-amber-400/70 bg-slate-950 px-2.5 py-2 text-xs font-bold text-white outline-none focus:border-amber-300"
              >
                {businesses.map((biz) => (
                  <option
                    key={biz.id}
                    value={biz.id}
                    className="bg-slate-950 text-white"
                  >
                    {biz.name} ({biz.code})
                  </option>
                ))}
              </select>
            ) : (
              <p className="truncate rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs font-bold text-white">
                {activeBusiness.name}
              </p>
            )}
          </div>
        )}

        <nav aria-label="Menú principal" className="flex-1 space-y-2 p-4">
          {NAV_ITEMS.filter((item) => !item.adminOnly || isAdmin).map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`flex items-center gap-3 rounded-xl border-2 px-4 py-3 text-sm font-semibold transition ${
                  active
                    ? "border-amber-200 bg-amber-400 text-slate-950 shadow-md"
                    : "border-slate-800 bg-slate-900/70 text-slate-100 hover:border-amber-400/70 hover:bg-slate-800 hover:text-white"
                }`}
              >
                <Icon className="h-5 w-5 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="space-y-3 border-t-2 border-slate-700 p-4">
          <div className="rounded-xl border-2 border-slate-700 bg-slate-900 p-3">
            <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-amber-300">
              <Eye className="h-4 w-4" />
              <span>Tamaño de letra</span>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  ["normal", "A"],
                  ["large", "A+"],
                  ["xlarge", "A++"],
                ] as const
              ).map(([scale, label]) => (
                <button
                  key={scale}
                  type="button"
                  onClick={() => applyTextScale(scale)}
                  aria-pressed={textScale === scale}
                  className={`rounded-lg border-2 py-1.5 text-xs font-bold transition ${
                    textScale === scale
                      ? "border-amber-200 bg-amber-400 text-slate-950"
                      : "border-slate-700 bg-slate-800 text-slate-100 hover:border-slate-500"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-xl border-2 border-slate-700 bg-slate-900 px-3.5 py-2.5">
            <p className="truncate text-sm font-bold text-white">
              {user?.fullName}
            </p>
            <div className="mt-1 flex items-center justify-between gap-2 text-xs text-slate-300">
              <span className="truncate">@{user?.username}</span>
              <span className="rounded-md bg-amber-400 px-2 py-0.5 text-xs font-bold text-slate-950">
                {user?.role}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void logout()}
            className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-slate-500 bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:border-red-400 hover:bg-red-700"
          >
            <LogOut className="h-4 w-4" />
            Cerrar sesión
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-4 border-b-4 border-amber-400 bg-slate-900 px-6 py-4 text-white shadow-lg lg:px-8 print:hidden">
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border-2 border-amber-200 bg-amber-400 text-slate-950 shadow">
              <ActiveIcon className="h-6 w-6" />
            </div>
            <div className="leading-tight">
              <p className="text-xs font-bold uppercase tracking-wider text-amber-300">
                Sección actual
              </p>
              <p className="text-xl font-extrabold tracking-tight text-white sm:text-2xl">
                {activeItem.label}
              </p>
              <p className="mt-0.5 text-xs font-medium text-slate-200">
                {activeItem.subtitle}
              </p>
            </div>
          </div>

          {activeItem.href !== "/pos" ? (
            <Link
              href="/pos"
              className="inline-flex items-center gap-2 rounded-xl border-2 border-amber-200 bg-amber-400 px-4 py-2.5 text-sm font-bold text-slate-950 shadow transition hover:bg-amber-300"
            >
              <ShoppingCart className="h-5 w-5" />
              Ir a Punto de Venta
            </Link>
          ) : (
            <div className="rounded-xl border-2 border-amber-400/70 bg-slate-800 px-4 py-2 text-xs font-bold text-amber-200">
              Atajos activos: F2 Buscar · F8 Emitir
            </div>
          )}
        </header>

        {pendingArcaCount > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-b-4 border-red-800 bg-red-600 px-6 py-2.5 text-sm font-bold text-white shadow print:hidden lg:px-8">
            <div className="flex items-center gap-2.5">
              <AlertTriangle className="h-5 w-5 shrink-0" />
              <span>
                ¡ALERTA ARCA! Hay {pendingArcaCount} comprobante(s) fiscal(es)
                SIN CAE que todavía NO impactaron en ARCA.
              </span>
            </div>
            <Link
              href="/comprobantes"
              className="rounded-lg border-2 border-white bg-white px-3 py-1 text-xs font-extrabold text-red-700 hover:bg-red-50"
            >
              Ver y reintentar ahora
            </Link>
          </div>
        )}

        <main
          key={activeBusiness?.id ?? "default"}
          className="flex-1 overflow-y-auto p-6 lg:p-8"
        >
          {children}
        </main>
      </div>
    </div>
  );
}
