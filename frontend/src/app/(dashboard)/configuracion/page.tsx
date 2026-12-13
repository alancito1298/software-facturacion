"use client";

import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  FileKey2,
  Save,
  ShieldCheck,
  Upload,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { apiFetch, ApiError } from "@/lib/api-client";
import { formatDate } from "@/lib/formatters";
import type { FiscalConfig } from "@/types/api";

export default function ConfiguracionPage() {
  const { isAdmin } = useAuth();
  const [config, setConfig] = useState<FiscalConfig | null>(null);
  const [daysUntilCertExpiry, setDaysUntilCertExpiry] = useState<number | null>(
    null,
  );
  const [loading, setLoading] = useState(true);

  const computeExpiryDays = (isoDate: string | null) =>
    isoDate
      ? Math.ceil(
          (new Date(isoDate).getTime() - Date.now()) / (1000 * 60 * 60 * 24),
        )
      : null;

  const [cuit, setCuit] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [tradeName, setTradeName] = useState("");
  const [ivaCondition, setIvaCondition] = useState<
    "RESPONSABLE_INSCRIPTO" | "MONOTRIBUTISTA"
  >("RESPONSABLE_INSCRIPTO");
  const [grossIncomeNumber, setGrossIncomeNumber] = useState("");
  const [activityStartDate, setActivityStartDate] = useState("");
  const [fiscalAddress, setFiscalAddress] = useState("");
  const [pointOfSale, setPointOfSale] = useState("1");
  const [arcaEnvironment, setArcaEnvironment] = useState<
    "MOCK" | "HOMOLOGACION" | "PRODUCCION"
  >("MOCK");
  const [allowNegativeStock, setAllowNegativeStock] = useState(false);

  const [certPem, setCertPem] = useState("");
  const [keyPem, setKeyPem] = useState("");
  const [certFileName, setCertFileName] = useState<string | null>(null);
  const [keyFileName, setKeyFileName] = useState<string | null>(null);

  const [savingConfig, setSavingConfig] = useState(false);
  const [uploadingCerts, setUploadingCerts] = useState(false);
  const [message, setMessage] = useState<{
    type: "ok" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    apiFetch<FiscalConfig>("/fiscal-config")
      .then((data) => {
        if (!active) return;
        setConfig(data);
        setDaysUntilCertExpiry(computeExpiryDays(data.certExpiresAt));
        setCuit(data.cuit ?? "");
        setBusinessName(data.businessName ?? "");
        setTradeName(data.tradeName ?? "");
        setIvaCondition(data.ivaCondition);
        setGrossIncomeNumber(data.grossIncomeNumber ?? "");
        setActivityStartDate(
          data.activityStartDate ? data.activityStartDate.slice(0, 10) : "",
        );
        setFiscalAddress(data.fiscalAddress ?? "");
        setPointOfSale(String(data.pointOfSale ?? 1));
        setArcaEnvironment(data.arcaEnvironment);
        setAllowNegativeStock(Boolean(data.allowNegativeStock));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (!isAdmin) {
    return (
      <div className="mx-auto max-w-2xl rounded-xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-800">
        Esta sección es exclusiva para usuarios con rol <strong>ADMIN</strong>.
      </div>
    );
  }

  if (loading) {
    return <p className="text-sm text-zinc-500">Cargando configuración...</p>;
  }

  const handleSaveConfig = async (e: FormEvent) => {
    e.preventDefault();
    setSavingConfig(true);
    setMessage(null);
    try {
      const updated = await apiFetch<FiscalConfig>("/fiscal-config", {
        method: "PUT",
        body: JSON.stringify({
          cuit: cuit.replace(/\D/g, ""),
          businessName,
          tradeName: tradeName.trim() || undefined,
          ivaCondition,
          grossIncomeNumber: grossIncomeNumber.trim() || undefined,
          activityStartDate: activityStartDate || undefined,
          fiscalAddress,
          pointOfSale: Number(pointOfSale),
          arcaEnvironment,
          allowNegativeStock,
        }),
      });
      setConfig(updated);
      setDaysUntilCertExpiry(computeExpiryDays(updated.certExpiresAt));
      setMessage({
        type: "ok",
        text: "Configuración fiscal guardada correctamente.",
      });
    } catch (err) {
      setMessage({
        type: "error",
        text:
          err instanceof ApiError
            ? err.message
            : "Error guardando configuración fiscal.",
      });
    } finally {
      setSavingConfig(false);
    }
  };

  const handleReadFile =
    (target: "cert" | "key") => async (e: ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const text = await file.text();
      if (target === "cert") {
        setCertPem(text);
        setCertFileName(file.name);
      } else {
        setKeyPem(text);
        setKeyFileName(file.name);
      }
    };

  const handleUploadCerts = async (e: FormEvent) => {
    e.preventDefault();
    setUploadingCerts(true);
    setMessage(null);
    try {
      const updated = await apiFetch<FiscalConfig>(
        "/fiscal-config/certificates",
        {
          method: "POST",
          body: JSON.stringify({ certPem, keyPem }),
        },
      );
      setConfig(updated);
      setDaysUntilCertExpiry(computeExpiryDays(updated.certExpiresAt));
      setCertPem("");
      setKeyPem("");
      setCertFileName(null);
      setKeyFileName(null);
      setMessage({
        type: "ok",
        text: "Certificado y clave privada validados y guardados correctamente.",
      });
    } catch (err) {
      setMessage({
        type: "error",
        text:
          err instanceof ApiError
            ? err.message
            : "Error validando certificados digitales.",
      });
    } finally {
      setUploadingCerts(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">
          Configuración Fiscal y ARCA
        </h1>
        <p className="text-sm text-zinc-500">
          Datos fiscales del comercio, punto de venta, certificados digitales y
          ambiente ARCA.
        </p>
      </div>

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

      <form
        onSubmit={handleSaveConfig}
        className="space-y-5 rounded-2xl border border-zinc-200 bg-white p-6"
      >
        <h2 className="text-sm font-semibold uppercase tracking-wide text-zinc-500">
          Datos del Comercio
        </h2>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-700">
              CUIT del comercio (11 dígitos) *
            </label>
            <input
              required
              value={cuit}
              onChange={(e) => setCuit(e.target.value)}
              placeholder="20111111112"
              className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm font-mono"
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
                  e.target.value as "RESPONSABLE_INSCRIPTO" | "MONOTRIBUTISTA",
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
            className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-700">
              Punto de Venta ARCA *
            </label>
            <input
              type="number"
              min="1"
              max="99999"
              required
              value={pointOfSale}
              onChange={(e) => setPointOfSale(e.target.value)}
              className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm font-mono"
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

        <div className="grid gap-4 border-t border-zinc-100 pt-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-700">
              Ambiente ARCA activo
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
              <option value="MOCK">MOCK (Desarrollo local sin certificados)</option>
              <option value="HOMOLOGACION">
                HOMOLOGACION (Testing oficial ARCA)
              </option>
              <option value="PRODUCCION">
                PRODUCCION (Comprobantes fiscales reales)
              </option>
            </select>
          </div>

          <div className="flex items-end pb-2">
            <label className="flex items-center gap-2 text-xs text-zinc-700">
              <input
                type="checkbox"
                checked={allowNegativeStock}
                onChange={(e) => setAllowNegativeStock(e.target.checked)}
                className="rounded border-zinc-300"
              />
              Permitir vender/ajustar con stock negativo en mostrador
            </label>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={savingConfig}
            className="inline-flex items-center gap-2 rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            {savingConfig ? "Guardando..." : "Guardar configuración"}
          </button>
        </div>
      </form>

      {/* Sección Certificados Digitales ARCA */}
      <section className="space-y-4 rounded-2xl border border-zinc-200 bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FileKey2 className="h-5 w-5 text-zinc-700" />
            <div>
              <h2 className="text-sm font-semibold uppercase tracking-wide text-zinc-700">
                Certificados Digitales ARCA (.crt y .key)
              </h2>
              <p className="text-xs text-zinc-500">
                Se valida criptográficamente que el certificado X.509 coincida
                con su clave privada antes de guardar.
              </p>
            </div>
          </div>

          {config?.hasCertificate ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-medium text-emerald-800">
              <ShieldCheck className="h-3.5 w-3.5" />
              Certificado cargado
            </span>
          ) : (
            <span className="rounded-full bg-zinc-100 px-3 py-1 text-xs font-medium text-zinc-600">
              Sin certificado
            </span>
          )}
        </div>

        {config?.hasCertificate && (
          <div
            className={`rounded-xl border p-4 text-xs ${
              daysUntilCertExpiry !== null && daysUntilCertExpiry <= 30
                ? "border-amber-300 bg-amber-50 text-amber-900"
                : "border-zinc-200 bg-zinc-50 text-zinc-700"
            }`}
          >
            <p>
              <strong>Titular (Subject):</strong> {config.certSubject ?? "—"}
            </p>
            <p className="mt-1">
              <strong>Vencimiento:</strong>{" "}
              {config.certExpiresAt ? formatDate(config.certExpiresAt) : "—"}
              {daysUntilCertExpiry !== null && (
                <span className="ml-2 font-semibold">
                  ({daysUntilCertExpiry > 0
                    ? `faltan ${daysUntilCertExpiry} días`
                    : "CERTIFICADO VENCIDO"})
                </span>
              )}
            </p>
          </div>
        )}

        <form onSubmit={handleUploadCerts} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700">
                Certificado X.509 (.crt / .pem)
              </label>
              <input
                type="file"
                accept=".crt,.pem,.cer"
                onChange={(e) => void handleReadFile("cert")(e)}
                className="mb-2 block w-full text-xs text-zinc-600 file:mr-3 file:rounded-lg file:border-0 file:bg-zinc-100 file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-zinc-800 hover:file:bg-zinc-200"
              />
              {certFileName && (
                <p className="mb-1 text-[11px] text-emerald-700">
                  Cargado: {certFileName}
                </p>
              )}
              <textarea
                rows={4}
                required
                value={certPem}
                onChange={(e) => setCertPem(e.target.value)}
                placeholder="-----BEGIN CERTIFICATE-----"
                className="w-full rounded-lg border border-zinc-300 p-2 font-mono text-[11px]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700">
                Clave Privada (.key)
              </label>
              <input
                type="file"
                accept=".key,.pem"
                onChange={(e) => void handleReadFile("key")(e)}
                className="mb-2 block w-full text-xs text-zinc-600 file:mr-3 file:rounded-lg file:border-0 file:bg-zinc-100 file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-zinc-800 hover:file:bg-zinc-200"
              />
              {keyFileName && (
                <p className="mb-1 text-[11px] text-emerald-700">
                  Cargado: {keyFileName}
                </p>
              )}
              <textarea
                rows={4}
                required
                value={keyPem}
                onChange={(e) => setKeyPem(e.target.value)}
                placeholder="-----BEGIN PRIVATE KEY-----"
                className="w-full rounded-lg border border-zinc-300 p-2 font-mono text-[11px]"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={uploadingCerts}
              className="inline-flex items-center gap-2 rounded-lg border border-zinc-900 bg-white px-4 py-2 text-sm font-medium text-zinc-900 hover:bg-zinc-50 disabled:opacity-50"
            >
              <Upload className="h-4 w-4" />
              {uploadingCerts
                ? "Validando y guardando..."
                : "Validar y guardar certificados"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
