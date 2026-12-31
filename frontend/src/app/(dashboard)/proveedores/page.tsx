"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Pencil, Plus, Search, X } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { apiFetch, ApiError } from "@/lib/api-client";
import { formatCuit } from "@/lib/formatters";
import type { Supplier } from "@/types/api";

export default function ProveedoresPage() {
  const { isAdmin } = useAuth();
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<Supplier | null | undefined>(undefined);

  const [name, setName] = useState("");
  const [cuit, setCuit] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [address, setAddress] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const loadSuppliers = useCallback(async (q: string) => {
    setLoading(true);
    try {
      const qs = q.trim() ? `?q=${encodeURIComponent(q.trim())}` : "";
      const data = await apiFetch<Supplier[]>(`/suppliers${qs}`);
      setSuppliers(data);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadSuppliers(search);
    }, 200);
    return () => clearTimeout(timer);
  }, [search, loadSuppliers]);

  const openModal = (supplier: Supplier | null) => {
    setEditing(supplier);
    setName(supplier?.name ?? "");
    setCuit(supplier?.cuit ?? "");
    setPhone(supplier?.phone ?? "");
    setEmail(supplier?.email ?? "");
    setAddress(supplier?.address ?? "");
    setError(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const payload = {
        name,
        cuit: cuit.replace(/\D/g, "") || undefined,
        phone: phone.trim() || undefined,
        email: email.trim() || undefined,
        address: address.trim() || undefined,
      };
      if (editing) {
        await apiFetch(`/suppliers/${editing.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
      } else {
        await apiFetch("/suppliers", {
          method: "POST",
          body: JSON.stringify(payload),
        });
      }
      setEditing(undefined);
      void loadSuppliers(search);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "No se pudo guardar el proveedor",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">
            Proveedores
          </h1>
          <p className="text-sm text-zinc-500">
            Proveedores habilitados para asociar códigos y costos en el catálogo.
          </p>
        </div>

        <button
          type="button"
          onClick={() => openModal(null)}
          className="inline-flex items-center gap-2 rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800"
        >
          <Plus className="h-4 w-4" />
          Nuevo distribuidor / proveedor
        </button>
      </div>

      <div className="relative max-w-md">
        <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-zinc-400" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Buscar por nombre o CUIT..."
          className="w-full rounded-lg border border-zinc-300 bg-white py-2 pr-3 pl-9 text-sm outline-none focus:border-zinc-900"
        />
      </div>

      <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white">
        {/* Vista tarjetas en móvil */}
        <div className="md:hidden">
          {loading ? (
            <p className="p-6 text-center text-sm text-zinc-500">
              Cargando proveedores...
            </p>
          ) : suppliers.length === 0 ? (
            <p className="p-6 text-center text-sm text-zinc-500">
              No hay proveedores registrados.
            </p>
          ) : (
            <div className="divide-y divide-zinc-200">
              {suppliers.map((sup) => (
                <div
                  key={sup.id}
                  className="flex items-start justify-between gap-3 p-3.5"
                >
                  <div className="min-w-0 space-y-0.5">
                    <p className="font-semibold text-zinc-900">{sup.name}</p>
                    <p className="font-mono text-xs text-zinc-600">
                      {sup.cuit ? `CUIT ${formatCuit(sup.cuit)}` : "Sin CUIT"}
                    </p>
                    <p className="text-xs text-zinc-500">
                      {[sup.phone, sup.email].filter(Boolean).join(" · ") ||
                        "Sin contacto"}
                    </p>
                    <p className="text-xs font-medium text-zinc-700">
                      {sup._count?.products ?? 0} artículos vinculados
                    </p>
                  </div>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => openModal(sup)}
                      className="shrink-0 rounded-lg border border-zinc-300 p-2 text-zinc-700 hover:bg-zinc-100"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Vista tabla en tablet y escritorio */}
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full text-left text-sm">
          <thead className="border-b border-zinc-200 bg-zinc-50 text-xs uppercase text-zinc-500">
            <tr>
              <th className="px-4 py-3">Razón social</th>
              <th className="px-4 py-3">CUIT</th>
              <th className="px-4 py-3">Contacto</th>
              <th className="px-4 py-3 text-right">Artículos</th>
              {isAdmin && <th className="px-4 py-3 text-right">Acciones</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {loading ? (
              <tr>
                <td colSpan={5} className="p-8 text-center text-zinc-500">
                  Cargando proveedores...
                </td>
              </tr>
            ) : suppliers.length === 0 ? (
              <tr>
                <td colSpan={5} className="p-8 text-center text-zinc-500">
                  No hay proveedores registrados.
                </td>
              </tr>
            ) : (
              suppliers.map((sup) => (
                <tr key={sup.id} className="hover:bg-zinc-50">
                  <td className="px-4 py-3 font-medium text-zinc-900">
                    {sup.name}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-zinc-600">
                    {formatCuit(sup.cuit)}
                  </td>
                  <td className="px-4 py-3 text-xs text-zinc-600">
                    {[sup.phone, sup.email].filter(Boolean).join(" · ") || "—"}
                  </td>
                  <td className="px-4 py-3 text-right text-zinc-700">
                    {sup._count?.products ?? 0}
                  </td>
                  {isAdmin && (
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => openModal(sup)}
                        className="rounded-lg p-1.5 text-zinc-600 hover:bg-zinc-100"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
        </div>
      </div>

      {editing !== undefined && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-3 sm:p-4">
          <div className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-2xl border border-zinc-200 bg-white p-4 shadow-xl sm:p-6">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-semibold text-zinc-900">
                {editing ? "Editar proveedor" : "Nuevo proveedor"}
              </h2>
              <button
                type="button"
                onClick={() => setEditing(undefined)}
                className="rounded-lg p-1 text-zinc-500 hover:bg-zinc-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-700">
                  Nombre / Razón social *
                </label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-700">
                  CUIT (11 dígitos)
                </label>
                <input
                  value={cuit}
                  onChange={(e) => setCuit(e.target.value)}
                  placeholder="30712345678"
                  className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm font-mono"
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-700">
                    Teléfono
                  </label>
                  <input
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-700">
                    Email
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-700">
                  Dirección
                </label>
                <input
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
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
                  onClick={() => setEditing(undefined)}
                  className="rounded-lg border border-zinc-300 px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
                >
                  {saving ? "Guardando..." : "Guardar"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
