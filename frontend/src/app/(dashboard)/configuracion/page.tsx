"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Database,
  FileKey2,
  Pencil,
  Plus,
  Power,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  XCircle,
} from "lucide-react";
import { AfipCertsModal } from "@/components/afip/AfipCertsModal";
import { AfipProfileModal } from "@/components/afip/AfipProfileModal";
import { useAuth } from "@/context/AuthContext";
import { apiFetch, ApiError } from "@/lib/api-client";
import { formatDate } from "@/lib/formatters";
import type {
  ArcaConnectionTestResult,
  ArcaTaxpayerInfo,
  FiscalConfig,
} from "@/types/api";

const ENV_BADGE: Record<
  FiscalConfig["arcaEnvironment"],
  { label: string; className: string }
> = {
  MOCK: {
    label: "MOCK",
    className: "bg-zinc-100 text-zinc-700 border-zinc-200",
  },
  HOMOLOGACION: {
    label: "HOMOLOGACIÓN",
    className: "bg-amber-50 text-amber-800 border-amber-200",
  },
  PRODUCCION: {
    label: "PRODUCCIÓN",
    className: "bg-emerald-50 text-emerald-800 border-emerald-200",
  },
};

function computeExpiryDays(isoDate: string | null): number | null {
  if (!isoDate) return null;
  return Math.ceil(
    (new Date(isoDate).getTime() - Date.now()) / (1000 * 60 * 60 * 24),
  );
}

export default function ConfiguracionPage() {
  const { isAdmin } = useAuth();
  const [profiles, setProfiles] = useState<FiscalConfig[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<{
    type: "ok" | "error";
    text: string;
  } | null>(null);

  // Modals
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [editingProfile, setEditingProfile] = useState<FiscalConfig | null>(
    null,
  );
  const [certsProfile, setCertsProfile] = useState<FiscalConfig | null>(null);

  // Action states
  const [activatingId, setActivatingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [connectionResult, setConnectionResult] =
    useState<ArcaConnectionTestResult | null>(null);

  // Padrón test tool
  const [padronCuit, setPadronCuit] = useState("");
  const [padronLoading, setPadronLoading] = useState(false);
  const [padronResult, setPadronResult] = useState<ArcaTaxpayerInfo | null>(
    null,
  );
  const [padronError, setPadronError] = useState<string | null>(null);

  const loadProfiles = useCallback(async () => {
    try {
      const list = await apiFetch<FiscalConfig[]>("/fiscal-config/profiles");
      setProfiles(list);
    } catch (err) {
      setMessage({
        type: "error",
        text:
          err instanceof ApiError
            ? err.message
            : "Error cargando perfiles AFIP.",
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isAdmin) return;
    let active = true;
    apiFetch<FiscalConfig[]>("/fiscal-config/profiles")
      .then((list) => {
        if (active) setProfiles(list);
      })
      .catch((err) => {
        if (!active) return;
        setMessage({
          type: "error",
          text:
            err instanceof ApiError
              ? err.message
              : "Error cargando perfiles AFIP.",
        });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isAdmin]);

  const activeProfile = useMemo(
    () => profiles.find((p) => p.isActive) ?? profiles[0] ?? null,
    [profiles],
  );

  const activeExpiryDays = activeProfile
    ? computeExpiryDays(activeProfile.certExpiresAt)
    : null;

  if (!isAdmin) {
    return (
      <div className="mx-auto max-w-2xl rounded-xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-800">
        Esta sección es exclusiva para usuarios con rol <strong>ADMIN</strong>.
      </div>
    );
  }

  if (loading) {
    return (
      <p className="text-sm text-zinc-500">
        Cargando panel de configuración AFIP / ARCA...
      </p>
    );
  }

  const handleActivate = async (profile: FiscalConfig) => {
    setActivatingId(profile.id);
    setMessage(null);
    try {
      await apiFetch<FiscalConfig>(
        `/fiscal-config/profiles/${profile.id}/activate`,
        { method: "POST" },
      );
      await loadProfiles();
      setMessage({
        type: "ok",
        text: `Perfil "${profile.name}" (${profile.arcaEnvironment} · PV ${profile.pointOfSale}) activado correctamente.`,
      });
    } catch (err) {
      setMessage({
        type: "error",
        text:
          err instanceof ApiError
            ? err.message
            : "Error activando el perfil AFIP.",
      });
    } finally {
      setActivatingId(null);
    }
  };

  const handleDelete = async (profile: FiscalConfig) => {
    setDeletingId(profile.id);
    setMessage(null);
    try {
      await apiFetch<{ deleted: true }>(
        `/fiscal-config/profiles/${profile.id}`,
        { method: "DELETE" },
      );
      setConfirmDeleteId(null);
      await loadProfiles();
      setMessage({
        type: "ok",
        text: `Perfil "${profile.name}" eliminado.`,
      });
    } catch (err) {
      setMessage({
        type: "error",
        text:
          err instanceof ApiError
            ? err.message
            : "No se pudo eliminar el perfil.",
      });
    } finally {
      setDeletingId(null);
    }
  };

  const handleTestConnection = async (profileId?: string) => {
    const key = profileId ?? "active";
    setTestingId(key);
    setMessage(null);
    try {
      const res = await apiFetch<ArcaConnectionTestResult>(
        "/arca/test-connection",
        {
          method: "POST",
          body: JSON.stringify(profileId ? { profileId } : {}),
        },
      );
      setConnectionResult(res);
    } catch (err) {
      setMessage({
        type: "error",
        text:
          err instanceof ApiError
            ? err.message
            : "Error al probar la conexión con AFIP/ARCA.",
      });
    } finally {
      setTestingId(null);
    }
  };

  const handleTestPadron = async (e: FormEvent) => {
    e.preventDefault();
    const clean = padronCuit.replace(/\D/g, "");
    if (!clean) return;
    setPadronLoading(true);
    setPadronError(null);
    setPadronResult(null);
    try {
      const data = await apiFetch<ArcaTaxpayerInfo>(`/arca/padron/${clean}`);
      setPadronResult(data);
    } catch (err) {
      setPadronError(
        err instanceof ApiError
          ? err.message
          : "No se pudo consultar el Padrón AFIP para ese CUIT.",
      );
    } finally {
      setPadronLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Encabezado */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">
            Panel AFIP / ARCA
          </h1>
          <p className="text-sm text-zinc-500">
            Administrá perfiles fiscales, certificados cifrados en Neon, CSR y
            pruebas de conexión en vivo.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={testingId !== null || !activeProfile}
            onClick={() => void handleTestConnection(activeProfile?.id)}
            className="inline-flex items-center gap-2 rounded-lg border border-zinc-300 bg-white px-3.5 py-2 text-sm font-medium text-zinc-800 hover:bg-zinc-50 disabled:opacity-50"
          >
            <Activity
              className={`h-4 w-4 ${testingId ? "animate-pulse text-blue-600" : ""}`}
            />
            {testingId ? "Probando AFIP..." : "Probar conexión AFIP"}
          </button>

          <button
            type="button"
            onClick={() => {
              setEditingProfile(null);
              setProfileModalOpen(true);
            }}
            className="inline-flex items-center gap-2 rounded-lg bg-zinc-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-zinc-800"
          >
            <Plus className="h-4 w-4" />
            Nuevo perfil AFIP
          </button>
        </div>
      </div>

      {/* Feedback global */}
      {message && (
        <div
          className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-sm ${
            message.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          {message.type === "ok" ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertTriangle className="h-4 w-4 shrink-0" />
          )}
          {message.text}
        </div>
      )}

      {/* KPIs del Perfil Activo */}
      {activeProfile && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-zinc-200 bg-white p-4">
            <p className="text-[11px] font-medium uppercase tracking-wide text-zinc-500">
              Perfil Activo
            </p>
            <p className="mt-1 truncate text-base font-semibold text-zinc-900">
              {activeProfile.name}
            </p>
            <div className="mt-2 flex items-center gap-2">
              <span
                className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${ENV_BADGE[activeProfile.arcaEnvironment].className}`}
              >
                {ENV_BADGE[activeProfile.arcaEnvironment].label}
              </span>
            </div>
          </div>

          <div className="rounded-2xl border border-zinc-200 bg-white p-4">
            <p className="text-[11px] font-medium uppercase tracking-wide text-zinc-500">
              CUIT · Punto de Venta
            </p>
            <p className="mt-1 font-mono text-base font-semibold text-zinc-900">
              {activeProfile.cuit}
            </p>
            <p className="mt-1 text-xs text-zinc-600">
              PV {String(activeProfile.pointOfSale).padStart(5, "0")} ·{" "}
              {activeProfile.ivaCondition === "RESPONSABLE_INSCRIPTO"
                ? "Resp. Inscripto"
                : "Monotributista"}
            </p>
          </div>

          <div className="rounded-2xl border border-zinc-200 bg-white p-4">
            <p className="text-[11px] font-medium uppercase tracking-wide text-zinc-500">
              Certificado Digital
            </p>
            {activeProfile.hasCertificate ? (
              <>
                <p className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-emerald-700">
                  <ShieldCheck className="h-4 w-4" />
                  Cargado ({activeProfile.certStorage === "DATABASE" ? "Neon DB" : "Disco"})
                </p>
                <p
                  className={`mt-1 text-xs ${
                    activeExpiryDays !== null && activeExpiryDays <= 30
                      ? "font-semibold text-amber-700"
                      : "text-zinc-600"
                  }`}
                >
                  {activeProfile.certExpiresAt
                    ? `Vence ${formatDate(activeProfile.certExpiresAt)} (${
                        activeExpiryDays !== null && activeExpiryDays > 0
                          ? `${activeExpiryDays} días`
                          : "VENCIDO"
                      })`
                    : "Sin fecha"}
                </p>
              </>
            ) : (
              <>
                <p className="mt-1 text-sm font-semibold text-zinc-500">
                  Sin certificado
                </p>
                <button
                  type="button"
                  onClick={() => setCertsProfile(activeProfile)}
                  className="mt-1 text-xs font-medium text-blue-600 hover:underline"
                >
                  Generar CSR o subir .crt →
                </button>
              </>
            )}
          </div>

          <div className="rounded-2xl border border-zinc-200 bg-white p-4">
            <p className="text-[11px] font-medium uppercase tracking-wide text-zinc-500">
              Perfiles Guardados
            </p>
            <p className="mt-1 text-2xl font-semibold text-zinc-900">
              {profiles.length}
            </p>
            <p className="mt-1 text-xs text-zinc-500">
              Cambiá entre Homologación y Producción en un clic
            </p>
          </div>
        </div>
      )}

      {/* Resultado de prueba de conexión en vivo */}
      {connectionResult && (
        <section
          className={`rounded-2xl border p-5 ${
            connectionResult.connected
              ? "border-emerald-200 bg-emerald-50/70"
              : "border-amber-200 bg-amber-50/70"
          }`}
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              {connectionResult.connected ? (
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" />
              ) : (
                <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
              )}
              <div className="space-y-1 text-xs">
                <p className="text-sm font-semibold text-zinc-900">
                  Diagnóstico AFIP · {connectionResult.profileName} (
                  {connectionResult.environment} · PV{" "}
                  {connectionResult.pointOfSale})
                </p>
                <p className="text-zinc-700">
                  <strong>WSFEv1:</strong>{" "}
                  {connectionResult.wsfeOk ? "OK" : "Error"} —{" "}
                  {connectionResult.message}
                </p>
                <p className="text-zinc-700">
                  <strong>WSAA (Certificado / Ticket):</strong>{" "}
                  {connectionResult.wsaaOk ? "OK" : "Pendiente / Error"} —{" "}
                  {connectionResult.wsaaMessage}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setConnectionResult(null)}
              className="text-xs font-medium text-zinc-500 hover:text-zinc-800"
            >
              Ocultar
            </button>
          </div>
        </section>
      )}

      {/* Tabla de datos de perfiles AFIP / ARCA */}
      <section className="overflow-hidden rounded-2xl border border-zinc-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 px-6 py-4">
          <div>
            <h2 className="text-sm font-semibold uppercase tracking-wide text-zinc-700">
              Tabla de Perfiles AFIP / ARCA
            </h2>
            <p className="text-xs text-zinc-500">
              Gestioná múltiples ambientes (Mock, Homologación, Producción) y
              puntos de venta directamente desde la base de datos.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadProfiles()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs font-medium text-zinc-600 hover:bg-zinc-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Actualizar
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-zinc-200 bg-zinc-50 text-[11px] font-semibold uppercase tracking-wide text-zinc-500">
                <th className="px-5 py-3">Perfil / Razón Social</th>
                <th className="px-4 py-3">CUIT</th>
                <th className="px-4 py-3">PV / IVA</th>
                <th className="px-4 py-3">Ambiente</th>
                <th className="px-4 py-3">Certificado</th>
                <th className="px-4 py-3">Estado</th>
                <th className="px-5 py-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {profiles.map((p) => {
                const expDays = computeExpiryDays(p.certExpiresAt);
                const envInfo = ENV_BADGE[p.arcaEnvironment];

                return (
                  <tr
                    key={p.id}
                    className={
                      p.isActive ? "bg-emerald-50/30" : "hover:bg-zinc-50/70"
                    }
                  >
                    <td className="px-5 py-3.5">
                      <p className="font-semibold text-zinc-900">{p.name}</p>
                      <p className="text-xs text-zinc-500">{p.businessName}</p>
                    </td>

                    <td className="px-4 py-3.5 font-mono text-xs text-zinc-800">
                      {p.cuit}
                    </td>

                    <td className="px-4 py-3.5 text-xs">
                      <p className="font-mono font-semibold text-zinc-900">
                        PV {String(p.pointOfSale).padStart(5, "0")}
                      </p>
                      <p className="text-zinc-500">
                        {p.ivaCondition === "RESPONSABLE_INSCRIPTO"
                          ? "Resp. Inscripto"
                          : "Monotributista"}
                      </p>
                    </td>

                    <td className="px-4 py-3.5">
                      <span
                        className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${envInfo.className}`}
                      >
                        {envInfo.label}
                      </span>
                    </td>

                    <td className="px-4 py-3.5 text-xs">
                      {p.hasCertificate ? (
                        <div className="space-y-0.5">
                          <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                            <Database className="h-3.5 w-3.5" />
                            {p.certStorage === "DATABASE"
                              ? "Neon DB"
                              : "Disco"}
                          </span>
                          {p.certExpiresAt && (
                            <p
                              className={`text-[11px] ${
                                expDays !== null && expDays <= 30
                                  ? "font-semibold text-amber-700"
                                  : "text-zinc-500"
                              }`}
                            >
                              Vence {formatDate(p.certExpiresAt)}
                            </p>
                          )}
                        </div>
                      ) : p.hasPendingKey ? (
                        <span className="inline-flex rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-700">
                          CSR generado (falta .crt)
                        </span>
                      ) : (
                        <span className="text-zinc-400">Sin certificado</span>
                      )}
                    </td>

                    <td className="px-4 py-3.5">
                      {p.isActive ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                          <CheckCircle2 className="h-3 w-3" />
                          ACTIVO
                        </span>
                      ) : (
                        <span className="inline-flex rounded-full bg-zinc-100 px-2.5 py-0.5 text-[11px] font-medium text-zinc-600">
                          Inactivo
                        </span>
                      )}
                    </td>

                    <td className="px-5 py-3.5">
                      <div className="flex flex-wrap items-center justify-end gap-1.5">
                        {!p.isActive && (
                          <button
                            type="button"
                            disabled={activatingId === p.id}
                            onClick={() => void handleActivate(p)}
                            title="Activar este perfil"
                            className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-800 hover:bg-emerald-100 disabled:opacity-50"
                          >
                            <Power className="h-3.5 w-3.5" />
                            {activatingId === p.id ? "..." : "Activar"}
                          </button>
                        )}

                        <button
                          type="button"
                          disabled={testingId === p.id}
                          onClick={() => void handleTestConnection(p.id)}
                          title="Probar conexión AFIP de este perfil"
                          className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50"
                        >
                          <Activity className="h-3.5 w-3.5" />
                          Probar
                        </button>

                        <button
                          type="button"
                          onClick={() => setCertsProfile(p)}
                          title="Gestionar certificados y CSR"
                          className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                        >
                          <FileKey2 className="h-3.5 w-3.5" />
                          Certs / CSR
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setEditingProfile(p);
                            setProfileModalOpen(true);
                          }}
                          title="Editar perfil"
                          className="rounded-lg border border-zinc-200 bg-white p-1.5 text-zinc-600 hover:bg-zinc-50 hover:text-zinc-900"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>

                        {!p.isActive &&
                          (confirmDeleteId === p.id ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                disabled={deletingId === p.id}
                                onClick={() => void handleDelete(p)}
                                className="rounded-lg bg-red-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-red-700"
                              >
                                Confirmar
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="rounded-lg border border-zinc-200 px-2 py-1 text-[11px] text-zinc-600 hover:bg-zinc-50"
                              >
                                No
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(p.id)}
                              title="Eliminar perfil"
                              className="rounded-lg border border-zinc-200 bg-white p-1.5 text-zinc-500 hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          ))}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Herramienta de Prueba de Padrón AFIP */}
      <section className="rounded-2xl border border-zinc-200 bg-white p-6">
        <div className="mb-4">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-zinc-700">
            Prueba de Padrón AFIP (ws_sr_padron_a5)
          </h2>
          <p className="text-xs text-zinc-500">
            Consultá un CUIT usando el perfil activo (
            <strong>{activeProfile?.arcaEnvironment ?? "MOCK"}</strong>) para
            validar que la delegación de Padrón esté funcionando.
          </p>
        </div>

        <form
          onSubmit={handleTestPadron}
          className="flex flex-wrap items-center gap-3"
        >
          <input
            value={padronCuit}
            onChange={(e) => setPadronCuit(e.target.value)}
            placeholder="Ingresá un CUIT de 11 dígitos (ej: 30500010912)"
            className="w-full max-w-sm rounded-lg border border-zinc-300 px-3 py-2 font-mono text-sm"
          />
          <button
            type="submit"
            disabled={padronLoading || !padronCuit.trim()}
            className="inline-flex items-center gap-2 rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
          >
            <Search className="h-4 w-4" />
            {padronLoading ? "Consultando..." : "Consultar Padrón"}
          </button>
        </form>

        {padronError && (
          <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
            {padronError}
          </div>
        )}

        {padronResult && (
          <div className="mt-4 grid gap-3 rounded-xl border border-zinc-200 bg-zinc-50 p-4 text-xs sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <p className="text-[11px] text-zinc-500">Razón Social</p>
              <p className="font-semibold text-zinc-900">
                {padronResult.businessName}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-zinc-500">Condición IVA</p>
              <p className="font-semibold text-zinc-900">
                {padronResult.ivaCondition}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-zinc-500">Domicilio Fiscal</p>
              <p className="font-medium text-zinc-800">
                {padronResult.fiscalAddress || "—"}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-zinc-500">Origen / Estado</p>
              <p className="font-semibold text-emerald-700">
                {padronResult.source} · {padronResult.active ? "Activo" : "Inactivo"}
              </p>
            </div>
          </div>
        )}
      </section>

      {/* Modales */}
      {profileModalOpen && (
        <AfipProfileModal
          profile={editingProfile}
          onClose={() => {
            setProfileModalOpen(false);
            setEditingProfile(null);
          }}
          onSaved={(saved) => {
            setProfileModalOpen(false);
            setEditingProfile(null);
            void loadProfiles();
            setMessage({
              type: "ok",
              text: `Perfil "${saved.name}" guardado correctamente.`,
            });
          }}
        />
      )}

      {certsProfile && (
        <AfipCertsModal
          profile={certsProfile}
          onClose={() => setCertsProfile(null)}
          onUpdated={() => {
            void loadProfiles();
          }}
        />
      )}
    </div>
  );
}
