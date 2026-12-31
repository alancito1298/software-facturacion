"use client";

import { useState, type FormEvent } from "react";
import { Save, X } from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api-client";
import type { FiscalConfig } from "@/types/api";

interface AfipProfileModalProps {
  profile: FiscalConfig | null;
  onClose: () => void;
  onSaved: (saved: FiscalConfig) => void;
}

export function AfipProfileModal({
  profile,
  onClose,
  onSaved,
}: AfipProfileModalProps) {
  const isEditing = Boolean(profile);

  const [name, setName] = useState(profile?.name ?? "");
  const [cuit, setCuit] = useState(profile?.cuit ?? "");
  const [businessName, setBusinessName] = useState(profile?.businessName ?? "");
  const [tradeName, setTradeName] = useState(profile?.tradeName ?? "");
  const [ivaCondition, setIvaCondition] = useState<
    "RESPONSABLE_INSCRIPTO" | "MONOTRIBUTISTA"
  >(profile?.ivaCondition ?? "RESPONSABLE_INSCRIPTO");
  const [grossIncomeNumber, setGrossIncomeNumber] = useState(
    profile?.grossIncomeNumber ?? "",
  );
  const [activityStartDate, setActivityStartDate] = useState(
    profile?.activityStartDate ? profile.activityStartDate.slice(0, 10) : "",
  );
  const [fiscalAddress, setFiscalAddress] = useState(
    profile?.fiscalAddress ?? "",
  );
  const [pointOfSale, setPointOfSale] = useState(
    String(profile?.pointOfSale ?? 1),
  );
  const [arcaEnvironment, setArcaEnvironment] = useState<
    "MOCK" | "HOMOLOGACION" | "PRODUCCION"
  >(profile?.arcaEnvironment ?? "HOMOLOGACION");
  const [allowNegativeStock, setAllowNegativeStock] = useState(
    Boolean(profile?.allowNegativeStock),
  );
  const [isActive, setIsActive] = useState(Boolean(profile?.isActive));

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);

    const payload = {
      name: name.trim(),
      cuit: cuit.replace(/\D/g, ""),
      businessName: businessName.trim(),
      tradeName: tradeName.trim() || undefined,
      ivaCondition,
      grossIncomeNumber: grossIncomeNumber.trim() || undefined,
      activityStartDate: activityStartDate || undefined,
      fiscalAddress: fiscalAddress.trim(),
      pointOfSale: Number(pointOfSale),
      arcaEnvironment,
      allowNegativeStock,
      isActive: isActive || undefined,
    };

    try {
      const saved = isEditing
        ? await apiFetch<FiscalConfig>(`/fiscal-config/profiles/${profile!.id}`, {
            method: "PUT",
            body: JSON.stringify(payload),
          })
        : await apiFetch<FiscalConfig>("/fiscal-config/profiles", {
            method: "POST",
            body: JSON.stringify(payload),
          });
      onSaved(saved);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "No se pudo guardar el perfil AFIP.",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="afip-profile-modal-title"
    >
      <div className="max-h-[92dvh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-zinc-200 bg-white shadow-xl">
        <div className="flex items-center justify-between gap-2 border-b border-zinc-200 px-4 py-3 sm:px-6 sm:py-4">
          <div>
            <h2
              id="afip-profile-modal-title"
              className="text-base font-semibold text-zinc-900"
            >
              {isEditing ? "Editar perfil AFIP / ARCA" : "Nuevo perfil AFIP / ARCA"}
            </h2>
            <p className="text-xs text-zinc-500">
              Configurá los datos fiscales, punto de venta y ambiente AFIP.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar modal"
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-4 sm:p-6">
          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
              {error}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700">
                Nombre del perfil *
              </label>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ej: Producción - Sucursal Centro"
                className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700">
                Ambiente AFIP / ARCA *
              </label>
              <select
                value={arcaEnvironment}
                onChange={(e) =>
                  setArcaEnvironment(
                    e.target.value as "MOCK" | "HOMOLOGACION" | "PRODUCCION",
                  )
                }
                className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-medium"
              >
                <option value="MOCK">MOCK (Simulado local)</option>
                <option value="HOMOLOGACION">
                  HOMOLOGACION (Testing oficial AFIP)
                </option>
                <option value="PRODUCCION">
                  PRODUCCION (Comprobantes reales)
                </option>
              </select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700">
                CUIT del emisor (11 dígitos) *
              </label>
              <input
                required
                value={cuit}
                onChange={(e) => setCuit(e.target.value)}
                placeholder="20111111112"
                className="w-full rounded-lg border border-zinc-300 px-3 py-2 font-mono text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700">
                Condición frente al IVA *
              </label>
              <select
                value={ivaCondition}
                onChange={(e) =>
                  setIvaCondition(
                    e.target.value as
                      | "RESPONSABLE_INSCRIPTO"
                      | "MONOTRIBUTISTA",
                  )
                }
                className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm"
              >
                <option value="RESPONSABLE_INSCRIPTO">
                  Responsable Inscripto (Facturas A / B)
                </option>
                <option value="MONOTRIBUTISTA">
                  Monotributista (Factura C)
                </option>
              </select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700">
                Razón social *
              </label>
              <input
                required
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                placeholder="Ferretería Central S.R.L."
                className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700">
                Nombre de fantasía
              </label>
              <input
                value={tradeName}
                onChange={(e) => setTradeName(e.target.value)}
                className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-700">
              Domicilio fiscal *
            </label>
            <input
              required
              value={fiscalAddress}
              onChange={(e) => setFiscalAddress(e.target.value)}
              placeholder="Av. San Martín 1234, CABA"
              className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700">
                Punto de Venta *
              </label>
              <input
                type="number"
                min="1"
                max="99999"
                required
                value={pointOfSale}
                onChange={(e) => setPointOfSale(e.target.value)}
                className="w-full rounded-lg border border-zinc-300 px-3 py-2 font-mono text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700">
                Ingresos Brutos (IIBB)
              </label>
              <input
                value={grossIncomeNumber}
                onChange={(e) => setGrossIncomeNumber(e.target.value)}
                placeholder="901-123456-7"
                className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700">
                Inicio de actividades
              </label>
              <input
                type="date"
                value={activityStartDate}
                onChange={(e) => setActivityStartDate(e.target.value)}
                className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="space-y-2 border-t border-zinc-100 pt-3">
            <label className="flex items-center gap-2 text-xs text-zinc-700">
              <input
                type="checkbox"
                checked={allowNegativeStock}
                onChange={(e) => setAllowNegativeStock(e.target.checked)}
                className="rounded border-zinc-300"
              />
              Permitir vender/ajustar con stock negativo en mostrador
            </label>

            {!profile?.isActive && (
              <label className="flex items-center gap-2 text-xs font-medium text-zinc-800">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="rounded border-zinc-300"
                />
                Activar este perfil como vigente al guardar
              </label>
            )}
          </div>

          <div className="flex justify-end gap-2 border-t border-zinc-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-zinc-300 px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              {saving ? "Guardando..." : "Guardar perfil"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
