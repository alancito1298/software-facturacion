"use client";

import { useState, type ChangeEvent, type FormEvent } from "react";
import {
  CheckCircle2,
  Copy,
  Database,
  Download,
  FileKey2,
  KeyRound,
  ShieldCheck,
  Upload,
  X,
} from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api-client";
import { formatDate } from "@/lib/formatters";
import type { FiscalConfig, GeneratedCsrResult } from "@/types/api";

interface AfipCertsModalProps {
  profile: FiscalConfig;
  onClose: () => void;
  onUpdated: (updated: FiscalConfig) => void;
}

export function AfipCertsModal({
  profile,
  onClose,
  onUpdated,
}: AfipCertsModalProps) {
  const [tab, setTab] = useState<"upload" | "csr">("upload");
  const [currentProfile, setCurrentProfile] = useState<FiscalConfig>(profile);

  // Upload state
  const [certPem, setCertPem] = useState("");
  const [keyPem, setKeyPem] = useState("");
  const [certFileName, setCertFileName] = useState<string | null>(null);
  const [keyFileName, setKeyFileName] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  // CSR generator state
  const [commonName, setCommonName] = useState(
    `cajaclara-${profile.arcaEnvironment.toLowerCase()}-pv${profile.pointOfSale}`,
  );
  const [organizationName, setOrganizationName] = useState(
    profile.businessName,
  );
  const [generatingCsr, setGeneratingCsr] = useState(false);
  const [csrResult, setCsrResult] = useState<GeneratedCsrResult | null>(null);
  const [copiedCsr, setCopiedCsr] = useState(false);

  const [feedback, setFeedback] = useState<{
    type: "ok" | "error";
    text: string;
  } | null>(null);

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

  const handleUpload = async (e: FormEvent) => {
    e.preventDefault();
    setUploading(true);
    setFeedback(null);
    try {
      const updated = await apiFetch<FiscalConfig>(
        `/fiscal-config/profiles/${currentProfile.id}/certificates`,
        {
          method: "POST",
          body: JSON.stringify({
            certPem,
            keyPem: keyPem.trim() || undefined,
          }),
        },
      );
      setCurrentProfile(updated);
      onUpdated(updated);
      setCertPem("");
      setKeyPem("");
      setCertFileName(null);
      setKeyFileName(null);
      setFeedback({
        type: "ok",
        text: "Certificado y clave privada validados y guardados cifrados en Neon.",
      });
    } catch (err) {
      setFeedback({
        type: "error",
        text:
          err instanceof ApiError
            ? err.message
            : "Error validando certificados digitales.",
      });
    } finally {
      setUploading(false);
    }
  };

  const handleGenerateCsr = async (e: FormEvent) => {
    e.preventDefault();
    setGeneratingCsr(true);
    setFeedback(null);
    try {
      const result = await apiFetch<GeneratedCsrResult>(
        `/fiscal-config/profiles/${currentProfile.id}/generate-csr`,
        {
          method: "POST",
          body: JSON.stringify({
            commonName: commonName.trim() || undefined,
            organizationName: organizationName.trim() || undefined,
          }),
        },
      );
      setCsrResult(result);
      setCurrentProfile(result.profile);
      onUpdated(result.profile);
      setFeedback({
        type: "ok",
        text: "Clave privada RSA 2048 guardada cifrada en Neon y CSR listo para subir a AFIP/ARCA.",
      });
    } catch (err) {
      setFeedback({
        type: "error",
        text:
          err instanceof ApiError
            ? err.message
            : "Error generando clave privada y CSR.",
      });
    } finally {
      setGeneratingCsr(false);
    }
  };

  const downloadTextFile = (content: string, filename: string) => {
    const blob = new Blob([content], { type: "application/x-pem-file" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const copyCsr = async () => {
    if (!csrResult) return;
    await navigator.clipboard.writeText(csrResult.csrPem);
    setCopiedCsr(true);
    setTimeout(() => setCopiedCsr(false), 2000);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="afip-certs-modal-title"
    >
      <div className="max-h-[92dvh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-zinc-200 bg-white shadow-xl">
        <div className="flex items-center justify-between gap-2 border-b border-zinc-200 px-4 py-3 sm:px-6 sm:py-4">
          <div className="flex items-center gap-2.5">
            <FileKey2 className="h-5 w-5 text-zinc-700" />
            <div>
              <h2
                id="afip-certs-modal-title"
                className="text-base font-semibold text-zinc-900"
              >
                Certificados AFIP · {currentProfile.name}
              </h2>
              <p className="text-xs text-zinc-500">
                CUIT {currentProfile.cuit} · Ambiente{" "}
                {currentProfile.arcaEnvironment} · PV {currentProfile.pointOfSale}
              </p>
            </div>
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

        <div className="space-y-4 p-4 sm:p-6">
          {/* Estado actual del certificado */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200 bg-zinc-50 px-4 py-3 text-xs">
            <div className="space-y-0.5">
              <p className="font-medium text-zinc-800">
                Estado actual:{" "}
                {currentProfile.hasCertificate ? (
                  <span className="text-emerald-700">Certificado activo</span>
                ) : (
                  <span className="text-zinc-500">Sin certificado cargado</span>
                )}
              </p>
              {currentProfile.certSubject && (
                <p className="text-[11px] text-zinc-600">
                  <strong>Titular:</strong> {currentProfile.certSubject}
                </p>
              )}
              {currentProfile.certExpiresAt && (
                <p className="text-[11px] text-zinc-600">
                  <strong>Vencimiento:</strong>{" "}
                  {formatDate(currentProfile.certExpiresAt)}
                </p>
              )}
            </div>

            <div className="flex items-center gap-2">
              {currentProfile.certStorage === "DATABASE" && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-medium text-emerald-800">
                  <Database className="h-3 w-3" />
                  Cifrado en Neon DB
                </span>
              )}
              {currentProfile.hasPendingKey && (
                <span className="inline-flex items-center gap-1 rounded-full bg-blue-100 px-2.5 py-1 text-[11px] font-medium text-blue-800">
                  <KeyRound className="h-3 w-3" />
                  Clave CSR pendiente
                </span>
              )}
            </div>
          </div>

          {/* Tabs */}
          <div className="flex flex-wrap gap-2 border-b border-zinc-200">
            <button
              type="button"
              onClick={() => setTab("upload")}
              className={`border-b-2 px-4 py-2 text-xs font-semibold transition ${
                tab === "upload"
                  ? "border-zinc-900 text-zinc-900"
                  : "border-transparent text-zinc-500 hover:text-zinc-800"
              }`}
            >
              1. Cargar Certificado (.crt / .key)
            </button>
            <button
              type="button"
              onClick={() => setTab("csr")}
              className={`border-b-2 px-4 py-2 text-xs font-semibold transition ${
                tab === "csr"
                  ? "border-zinc-900 text-zinc-900"
                  : "border-transparent text-zinc-500 hover:text-zinc-800"
              }`}
            >
              2. Generar Clave + CSR (sin OpenSSL)
            </button>
          </div>

          {feedback && (
            <div
              className={`rounded-xl border px-4 py-3 text-xs ${
                feedback.type === "ok"
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                  : "border-red-200 bg-red-50 text-red-700"
              }`}
            >
              {feedback.text}
            </div>
          )}

          {tab === "upload" ? (
            <form onSubmit={handleUpload} className="space-y-4">
              {currentProfile.hasPendingKey && (
                <div className="flex items-start gap-2 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-xs text-blue-900">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" />
                  <p>
                    Este perfil ya tiene una <strong>clave privada generada y cifrada en Neon</strong>. Podés subir únicamente el archivo{" "}
                    <code>.crt</code> que te devolvió AFIP/ARCA y se vinculará automáticamente (o cargar una clave distinta abajo).
                  </p>
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-700">
                    Certificado X.509 (.crt / .pem) *
                  </label>
                  <input
                    type="file"
                    accept=".crt,.pem,.cer"
                    onChange={(e) => void handleReadFile("cert")(e)}
                    className="mb-2 block w-full text-xs text-zinc-600 file:mr-3 file:rounded-lg file:border-0 file:bg-zinc-100 file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-zinc-800 hover:file:bg-zinc-200"
                  />
                  {certFileName && (
                    <p className="mb-1 text-[11px] text-emerald-700">
                      Archivo: {certFileName}
                    </p>
                  )}
                  <textarea
                    rows={5}
                    required
                    value={certPem}
                    onChange={(e) => setCertPem(e.target.value)}
                    placeholder="-----BEGIN CERTIFICATE-----"
                    className="w-full rounded-lg border border-zinc-300 p-2 font-mono text-[11px]"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-700">
                    Clave Privada (.key){" "}
                    {currentProfile.hasPendingKey ? "(Opcional)" : "*"}
                  </label>
                  <input
                    type="file"
                    accept=".key,.pem"
                    onChange={(e) => void handleReadFile("key")(e)}
                    className="mb-2 block w-full text-xs text-zinc-600 file:mr-3 file:rounded-lg file:border-0 file:bg-zinc-100 file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-zinc-800 hover:file:bg-zinc-200"
                  />
                  {keyFileName && (
                    <p className="mb-1 text-[11px] text-emerald-700">
                      Archivo: {keyFileName}
                    </p>
                  )}
                  <textarea
                    rows={5}
                    required={!currentProfile.hasPendingKey}
                    value={keyPem}
                    onChange={(e) => setKeyPem(e.target.value)}
                    placeholder={
                      currentProfile.hasPendingKey
                        ? "Dejar vacío para usar la clave generada por el CSR..."
                        : "-----BEGIN PRIVATE KEY-----"
                    }
                    className="w-full rounded-lg border border-zinc-300 p-2 font-mono text-[11px]"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-lg border border-zinc-300 px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
                >
                  Cerrar
                </button>
                <button
                  type="submit"
                  disabled={uploading}
                  className="inline-flex items-center gap-2 rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
                >
                  <Upload className="h-4 w-4" />
                  {uploading
                    ? "Validando y guardando..."
                    : "Validar y guardar en Neon"}
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-4">
              <form onSubmit={handleGenerateCsr} className="space-y-4">
                <p className="text-xs text-zinc-600">
                  Genera un par de claves <strong>RSA 2048</strong> y un pedido
                  de certificado (<strong>CSR</strong>) con el formato oficial de
                  AFIP/ARCA (<code>serialNumber=CUIT {currentProfile.cuit}</code>).
                  La clave privada queda guardada cifrada con AES-256-GCM en Neon.
                </p>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-zinc-700">
                      Alias / Common Name (CN) *
                    </label>
                    <input
                      required
                      value={commonName}
                      onChange={(e) => setCommonName(e.target.value)}
                      className="w-full rounded-lg border border-zinc-300 px-3 py-2 font-mono text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-zinc-700">
                      Razón Social (O) *
                    </label>
                    <input
                      required
                      value={organizationName}
                      onChange={(e) => setOrganizationName(e.target.value)}
                      className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={generatingCsr}
                    className="inline-flex items-center gap-2 rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
                  >
                    <KeyRound className="h-4 w-4" />
                    {generatingCsr
                      ? "Generando RSA 2048..."
                      : "Generar clave + CSR"}
                  </button>
                </div>
              </form>

              {csrResult && (
                <div className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/50 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-emerald-900">
                      CSR generado ({csrResult.subject})
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          downloadTextFile(csrResult.csrPem, csrResult.filename)
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-800"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Descargar .csr
                      </button>
                      <button
                        type="button"
                        onClick={() => void copyCsr()}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-xs font-medium text-emerald-900 hover:bg-emerald-50"
                      >
                        {copiedCsr ? (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        {copiedCsr ? "Copiado" : "Copiar CSR"}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          downloadTextFile(
                            csrResult.privateKeyPem,
                            csrResult.filename.replace(/\.csr$/, ".key"),
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Respaldar .key
                      </button>
                    </div>
                  </div>

                  <textarea
                    readOnly
                    rows={5}
                    value={csrResult.csrPem}
                    className="w-full rounded-lg border border-emerald-200 bg-white p-2 font-mono text-[11px] text-zinc-800"
                  />

                  <ol className="list-inside list-decimal space-y-1 text-[11px] text-zinc-700">
                    <li>
                      Subí este archivo <code>.csr</code> en AFIP/ARCA (
                      <strong>WSASS</strong> para Homologación o{" "}
                      <strong>Administración de Certificados Digitales</strong>{" "}
                      para Producción).
                    </li>
                    <li>
                      Asociá los servicios <code>wsfe</code> y{" "}
                      <code>ws_sr_padron_a5</code> al alias del certificado.
                    </li>
                    <li>
                      Descargá el <code>.crt</code> que genera AFIP y cargalo en
                      la pestaña <strong>1. Cargar Certificado</strong> (ya no
                      necesitás subir la <code>.key</code>).
                    </li>
                  </ol>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
