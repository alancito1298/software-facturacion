"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  FileText,
  LayoutDashboard,
  LogOut,
  Package,
  Settings,
  Shield,
  ShoppingCart,
  Truck,
  Users,
  Wrench,
} from "lucide-react";
import type { ReactNode } from "react";
import { useAuth } from "@/context/AuthContext";

interface NavItem {
  label: string;
  href: string;
  icon: typeof LayoutDashboard;
  adminOnly?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { label: "Inicio", href: "/", icon: LayoutDashboard },
  { label: "Punto de Venta", href: "/pos", icon: ShoppingCart },
  { label: "Productos y Stock", href: "/productos", icon: Package },
  { label: "Comprobantes", href: "/comprobantes", icon: FileText },
  { label: "Clientes y Cta. Cte.", href: "/clientes", icon: Users },
  { label: "Proveedores", href: "/proveedores", icon: Truck },
  { label: "Usuarios", href: "/usuarios", icon: Shield, adminOnly: true },
  {
    label: "AFIP y Config.",
    href: "/configuracion",
    icon: Settings,
    adminOnly: true,
  },
];

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { user, isAdmin, logout } = useAuth();

  return (
    <div className="flex min-h-screen bg-zinc-50 text-zinc-900">
      <aside className="flex w-60 shrink-0 flex-col border-r border-zinc-200 bg-white print:hidden">
        <div className="flex h-16 items-center gap-2.5 border-b border-zinc-200 px-5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-zinc-900 text-white">
            <Wrench className="h-4 w-4" />
          </div>
          <div className="leading-tight">
            <p className="text-sm font-semibold">Ferretería POS</p>
            <p className="text-[11px] text-zinc-500">ERP · Stock · ARCA</p>
          </div>
        </div>

        <nav className="flex-1 space-y-1 p-3">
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
                className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition ${
                  active
                    ? "bg-zinc-900 text-white"
                    : "text-zinc-700 hover:bg-zinc-100"
                }`}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-zinc-200 p-3">
          <div className="mb-2 rounded-lg bg-zinc-50 px-3 py-2">
            <p className="truncate text-xs font-semibold text-zinc-900">
              {user?.fullName}
            </p>
            <div className="mt-0.5 flex items-center justify-between text-[11px] text-zinc-500">
              <span className="truncate">@{user?.username}</span>
              <span className="rounded bg-zinc-200 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-800">
                {user?.role}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void logout()}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-zinc-200 px-3 py-2 text-xs font-medium text-zinc-700 transition hover:bg-zinc-100"
          >
            <LogOut className="h-3.5 w-3.5" />
            Cerrar sesión
          </button>
        </div>
      </aside>

      <main className="flex-1 overflow-y-auto p-6">{children}</main>
    </div>
  );
}
