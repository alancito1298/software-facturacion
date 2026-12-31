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
  Menu,
  Package,
  Palette,
  Settings,
  Shield,
  ShoppingCart,
  Store,
  Truck,
  Users,
  X,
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
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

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

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [mobileMenuOpen]);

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
    document.documentElement.setAttribute("data-text-scale", initial);
    if (initial !== "large") {
      // Sincroniza estado luego del montaje para evitar mismatch de hidratación SSR
      queueMicrotask(() => setTextScale(initial));
    }
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute("data-text-scale", textScale);
  }, [textScale]);

  const applyTextScale = (next: TextScale) => {
    setTextScale(next);
    window.localStorage.setItem(TEXT_SCALE_KEY, next);
  };

  const renderSidebarContent = (isMobileDrawer: boolean) => (
    <>
      <div className="flex items-center justify-between gap-3 border-b-2 border-slate-700 px-4 py-4 lg:px-5 lg:py-5">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-400 text-slate-950 shadow lg:h-11 lg:w-11">
            <Store className="h-5 w-5 lg:h-6 lg:w-6" />
          </div>
          <div className="min-w-0 leading-tight">
            <p className="truncate text-lg font-extrabold tracking-tight text-white">
              CajaClara
            </p>
            <p className="truncate text-xs font-medium text-amber-300">
              POS · Stock · ARCA
            </p>
          </div>
        </div>
        {isMobileDrawer && (
          <button
            type="button"
            aria-label="Cerrar menú"
            onClick={() => setMobileMenuOpen(false)}
            className="rounded-xl border-2 border-slate-700 bg-slate-900 p-2 text-slate-200 hover:border-amber-400 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      {/* Selector / Indicador de Comercio Activo */}
      {activeBusiness && (
        <div className="border-b-2 border-slate-800 bg-slate-900/90 px-4 py-3">
          <div className="mb-1 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-300">
            <Building2 className="h-3.5 w-3.5 shrink-0" />
            <span>{isAdmin ? "Comercio activo" : "Tu comercio"}</span>
          </div>
          {isAdmin && businesses.length > 0 ? (
            <select
              aria-label="Cambiar comercio activo"
              value={activeBusiness.id}
              onChange={(e) => {
                switchBusiness(e.target.value);
                if (isMobileDrawer) setMobileMenuOpen(false);
              }}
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

      <nav
        aria-label="Menú principal"
        className="flex-1 space-y-1.5 overflow-y-auto p-3 lg:space-y-2 lg:p-4"
      >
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
              onClick={() => {
                if (isMobileDrawer) setMobileMenuOpen(false);
              }}
              aria-current={active ? "page" : undefined}
              className={`flex items-center gap-3 rounded-xl border-2 px-3.5 py-2.5 text-sm font-semibold transition lg:px-4 lg:py-3 ${
                active
                  ? "border-amber-200 bg-amber-400 text-slate-950 shadow-md"
                  : "border-slate-800 bg-slate-900/70 text-slate-100 hover:border-amber-400/70 hover:bg-slate-800 hover:text-white"
              }`}
            >
              <Icon className="h-5 w-5 shrink-0" />
              <span className="truncate">{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="space-y-2.5 border-t-2 border-slate-700 p-3.5 lg:space-y-3 lg:p-4">
        <div className="rounded-xl border-2 border-slate-700 bg-slate-900 p-2.5 lg:p-3">
          <div className="mb-1.5 flex items-center gap-2 text-xs font-semibold text-amber-300 lg:mb-2">
            <Eye className="h-4 w-4 shrink-0" />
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

        <div className="rounded-xl border-2 border-slate-700 bg-slate-900 px-3 py-2 lg:px-3.5 lg:py-2.5">
          <p className="truncate text-sm font-bold text-white">
            {user?.fullName}
          </p>
          <div className="mt-1 flex items-center justify-between gap-2 text-xs text-slate-300">
            <span className="truncate">@{user?.username}</span>
            <span className="shrink-0 rounded-md bg-amber-400 px-2 py-0.5 text-xs font-bold text-slate-950">
              {user?.role}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            if (isMobileDrawer) setMobileMenuOpen(false);
            void logout();
          }}
          className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-slate-500 bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:border-red-400 hover:bg-red-700"
        >
          <LogOut className="h-4 w-4" />
          Cerrar sesión
        </button>
      </div>
    </>
  );

  return (
    <div className="flex min-h-dvh w-full bg-slate-200/80 text-zinc-950">
      {/* Sidebar fijo en escritorio */}
      <aside className="hidden lg:sticky lg:top-0 lg:flex lg:h-dvh lg:w-64 xl:w-72 shrink-0 flex-col border-r-4 border-amber-400 bg-slate-950 text-white shadow-2xl print:hidden">
        {renderSidebarContent(false)}
      </aside>

      {/* Drawer lateral deslizable en móvil y tablet */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden print:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Menú de navegación"
        >
          <button
            type="button"
            aria-label="Cerrar menú lateral"
            onClick={() => setMobileMenuOpen(false)}
            className="fixed inset-0 bg-slate-950/65 backdrop-blur-[1px]"
          />
          <aside className="relative z-10 flex h-dvh w-[86vw] max-w-xs flex-col border-r-4 border-amber-400 bg-slate-950 text-white shadow-2xl">
            {renderSidebarContent(true)}
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex items-center justify-between gap-2 border-b-4 border-amber-400 bg-slate-900 px-3 py-2.5 text-white shadow-lg sm:gap-4 sm:px-5 sm:py-3.5 lg:px-8 lg:py-4 print:hidden">
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-4">
            <button
              type="button"
              aria-label="Abrir menú"
              aria-expanded={mobileMenuOpen}
              onClick={() => setMobileMenuOpen(true)}
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-2 border-amber-400/80 bg-slate-800 text-amber-300 transition hover:bg-slate-700 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>

            <div className="hidden h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 border-amber-200 bg-amber-400 text-slate-950 shadow sm:flex lg:h-12 lg:w-12">
              <ActiveIcon className="h-5 w-5 lg:h-6 lg:w-6" />
            </div>

            <div className="min-w-0 leading-tight">
              <p className="hidden text-xs font-bold uppercase tracking-wider text-amber-300 sm:block">
                {activeBusiness ? activeBusiness.name : "Sección actual"}
              </p>
              <p className="truncate text-base font-extrabold tracking-tight text-white sm:text-xl lg:text-2xl">
                {activeItem.label}
              </p>
              <p className="mt-0.5 hidden truncate text-xs font-medium text-slate-200 md:block">
                {activeItem.subtitle}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {activeItem.href !== "/pos" ? (
              <Link
                href="/pos"
                className="inline-flex items-center gap-1.5 rounded-xl border-2 border-amber-200 bg-amber-400 px-3 py-2 text-xs font-bold text-slate-950 shadow transition hover:bg-amber-300 sm:gap-2 sm:px-4 sm:py-2.5 sm:text-sm"
              >
                <ShoppingCart className="h-4 w-4 shrink-0 sm:h-5 sm:w-5" />
                <span className="sm:hidden">POS</span>
                <span className="hidden sm:inline">Ir a Punto de Venta</span>
              </Link>
            ) : (
              <div className="hidden rounded-xl border-2 border-amber-400/70 bg-slate-800 px-3 py-2 text-xs font-bold text-amber-200 md:block lg:px-4">
                Atajos activos: F2 Buscar · F8 Emitir
              </div>
            )}
          </div>
        </header>

        {pendingArcaCount > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b-4 border-red-800 bg-red-600 px-3 py-2 text-xs font-bold text-white shadow sm:gap-3 sm:px-6 sm:py-2.5 sm:text-sm lg:px-8 print:hidden">
            <div className="flex min-w-0 items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 sm:h-5 sm:w-5" />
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
          className="min-w-0 flex-1 overflow-x-clip p-3 sm:p-5 lg:p-8"
        >
          {children}
        </main>
      </div>
    </div>
  );
}
