"use client";

import { useState, type FormEvent } from "react";
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Pencil,
  Plus,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { apiFetch, ApiError } from "@/lib/api-client";
import { formatCuit } from "@/lib/formatters";
import type { BusinessRecord } from "@/types/api";

export default function ComerciosPage() {
  const router = useRouter();
  const { isAdmin, businesses, activeBusiness, switchBusiness, refreshBusinesses } =
    useAuth();

  const [modalBiz, setModalBiz] = useState<BusinessRecord | null | undefined>(
    undefined,
  );
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [cuit, setCuit] = useState("");
  const [address, setAddress] = useState("");
  const [phone, setPhone] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  if (!isAdmin) {
    return (
      <div className="mx-auto max-w-2xl rounded-xl border border-amber-300 bg-amber-50 p-6 text-sm font-semibold text-amber-900">
        La administración de comercios está restringida al rol{" "}
        <strong>ADMIN</strong>.
      </div>
    );
  }

  const openModal = (biz: BusinessRecord | null) => {
    setModalBiz(biz);
    setName(biz?.name ?? "");
    setCode(biz?.code ?? "");
    setCuit(biz?.cuit ?? "");
    setAddress(biz?.address ?? "");
    setPhone(biz?.phone ?? "");
    setError(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      if (modalBiz) {
        await apiFetch(`/businesses/${modalBiz.id}`, {
          method: "PATCH",
          body: JSON.stringify({
            name,
            cuit: cuit.replace(/\D/g, "") || null,
            address: address.trim() || null,
            phone: phone.trim() || null,
          }),
        });
        setFeedback(`Comercio "${name}" actualizado correctamente.`);
      } else {
        const created = await apiFetch<BusinessRecord>("/businesses", {
          method: "POST",
          body: JSON.stringify({
            name,
            code: code.trim() || undefined,
            cuit: cuit.replace(/\D/g, "") || undefined,
            address: address.trim() || undefined,
            phone: phone.trim() || undefined,
          }),
        });
        setFeedback(
          `Comercio "${created.name}" creado con su propio depósito, Consumidor Final, perfil AFIP y plantillas aisladas.`,
        );
      }
      setModalBiz(undefined);
      await refreshBusinesses();
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "No se pudo guardar el comercio.",
      );
    } finally {
      setSaving(false);
    }
  };

  const handleEnterBusiness = (biz: BusinessRecord, path = "/") => {
    switchBusiness(biz.id);
    router.push(path);
  };

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-white p-4">
        <div>
          <h1 className="text-xl font-bold text-zinc-950">
            Comercios registrados ({businesses.length})
          </h1>
          <p className="text-xs text-zinc-600">
            Cada comercio tiene su propio catálogo, stock, clientes, comprobantes,
            parte diario y configuración AFIP completamente aislados.
          </p>
        </div>

        <button
          type="button"
          onClick={() => openModal(null)}
          className="inline-flex items-center gap-2 rounded-xl bg-zinc-900 px-4 py-2.5 text-sm font-bold text-white hover:bg-zinc-800"
        >
          <Plus className="h-4 w-4" />
          Nuevo comercio
        </button>
      </div>

      {feedback && (
        <div className="flex items-center gap-2 rounded-xl border-2 border-emerald-500 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-900">
          <CheckCircle2 className="h-5 w-5 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {businesses.map((biz) => {
          const isCurrent = activeBusiness?.id === biz.id;
          return (
            <div
              key={biz.id}
              className={`flex flex-col justify-between rounded-xl border-2 bg-white p-5 shadow-sm ${
                isCurrent ? "border-amber-500 ring-2 ring-amber-300" : "border-zinc-200"
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-amber-400">
                      <Building2 className="h-5 w-5" />
                    </div>
                    <div>
                      <p className="text-base font-extrabold text-zinc-950">
                        {biz.name}
                      </p>
                      <p className="font-mono text-xs font-bold text-zinc-600">
                        {biz.code}
                        {biz.cuit ? ` · CUIT ${formatCuit(biz.cuit)}` : ""}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    title="Editar comercio"
                    onClick={() => openModal(biz)}
                    className="rounded-lg border border-zinc-300 p-1.5 text-zinc-700 hover:bg-zinc-100"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                </div>

                {biz.address && (
                  <p className="mt-2 text-xs text-zinc-600">{biz.address}</p>
                )}
                {biz.phone && (
                  <p className="text-xs text-zinc-600">Tel: {biz.phone}</p>
                )}

                <div className="mt-4 grid grid-cols-3 gap-2 rounded-lg bg-zinc-50 p-2.5 text-center text-xs">
                  <div>
                    <p className="font-extrabold text-zinc-950">
                      {biz._count?.users ?? 0}
                    </p>
                    <p className="text-zinc-600">Vendedores</p>
                  </div>
                  <div>
                    <p className="font-extrabold text-zinc-950">
                      {biz._count?.products ?? 0}
                    </p>
                    <p className="text-zinc-600">Productos</p>
                  </div>
                  <div>
                    <p className="font-extrabold text-zinc-950">
                      {biz._count?.documents ?? 0}
                    </p>
                    <p className="text-zinc-600">Ventas</p>
                  </div>
                </div>
              </div>

              <div className="mt-4 space-y-2.5 border-t border-zinc-200 pt-3">
                <p className="text-[11px] font-bold uppercase tracking-wide text-zinc-600">
                  Accesos directos al comercio
                </p>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      ["POS", "/pos"],
                      ["Productos", "/productos"],
                      ["Comprobantes", "/comprobantes"],
                      ["Parte Diario", "/parte-diario"],
                      ["Clientes", "/clientes"],
                      ["AFIP / Config", "/configuracion"],
                      ["Diseño", "/plantillas"],
                      ["Vendedores", `/usuarios?businessId=${biz.id}`],
                    ] as const
                  ).map(([label, path]) => (
                    <button
                      key={label}
                      type="button"
                      onClick={() => handleEnterBusiness(biz, path)}
                      className="rounded-lg border border-zinc-300 bg-zinc-50 px-2.5 py-1.5 text-left text-xs font-bold text-zinc-900 transition hover:border-slate-900 hover:bg-slate-900 hover:text-white"
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {isCurrent ? (
                  <span className="inline-flex w-full items-center justify-center gap-1 rounded-lg bg-amber-100 px-3 py-1.5 text-xs font-extrabold text-amber-950">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Comercio activo actualmente
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleEnterBusiness(biz, "/")}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-bold text-white hover:bg-slate-800"
                  >
                    Entrar al panel de este comercio
                    <ArrowRight className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {modalBiz !== undefined && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-4">
          <div className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-2xl border border-zinc-200 bg-white p-4 shadow-xl sm:p-6">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-bold text-zinc-950">
                {modalBiz ? "Editar comercio" : "Nuevo comercio aislado"}
              </h2>
              <button
                type="button"
                onClick={() => setModalBiz(undefined)}
                className="rounded-lg p-1 text-zinc-500 hover:bg-zinc-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-bold text-zinc-700">
                  Nombre del comercio *
                </label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ej: Sucursal Norte"
                  className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                />
              </div>

              {!modalBiz && (
                <div>
                  <label className="mb-1 block text-xs font-bold text-zinc-700">
                    Código interno (opcional)
                  </label>
                  <input
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="Ej: NORTE"
                    className="w-full rounded-lg border border-zinc-300 px-3 py-2 font-mono text-sm uppercase"
                  />
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-bold text-zinc-700">
                  CUIT (opcional)
                </label>
                <input
                  value={cuit}
                  onChange={(e) => setCuit(e.target.value)}
                  placeholder="20-12345678-9"
                  className="w-full rounded-lg border border-zinc-300 px-3 py-2 font-mono text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-zinc-700">
                  Domicilio
                </label>
                <input
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Av. Maipú 1500"
                  className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-zinc-700">
                  Teléfono
                </label>
                <input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="11-5555-9999"
                  className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                />
              </div>

              {error && (
                <div className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
                  {error}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalBiz(undefined)}
                  className="rounded-lg border border-zinc-300 px-4 py-2 text-sm font-semibold text-zinc-700 hover:bg-zinc-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-bold text-white hover:bg-zinc-800 disabled:opacity-50"
                >
                  {saving ? "Creando..." : "Guardar"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
