"use client";

import { useEffect, useState, type ChangeEvent } from "react";
import {
  CheckCircle2,
  Image as ImageIcon,
  Palette,
  RotateCcw,
  Save,
  Trash2,
  Upload,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { apiFetch, ApiError } from "@/lib/api-client";
import { formatARS } from "@/lib/formatters";
import type {
  DocumentTemplate,
  DocumentTemplateKind,
  FiscalConfig,
} from "@/types/api";

const TABS: Array<{
  kind: DocumentTemplateKind;
  label: string;
  badge: string;
  sampleTitle: string;
  sampleLetter: string;
  sampleCode: string;
}> = [
  {
    kind: "FACTURA",
    label: "Facturas (ARCA)",
    badge: "Fiscal",
    sampleTitle: "FACTURA C",
    sampleLetter: "C",
    sampleCode: "COD. 11",
  },
  {
    kind: "REMITO",
    label: "Remitos",
    badge: "Entrega",
    sampleTitle: "REMITO DE ENTREGA",
    sampleLetter: "R",
    sampleCode: "INTERNO",
  },
  {
    kind: "PRESUPUESTO",
    label: "Presupuestos",
    badge: "Cotización",
    sampleTitle: "PRESUPUESTO",
    sampleLetter: "P",
    sampleCode: "INTERNO",
  },
];

const COLOR_PRESETS: Array<{
  name: string;
  primary: string;
  accent: string;
}> = [
  { name: "Clásico", primary: "#18181b", accent: "#f59e0b" },
  { name: "Azul Pro", primary: "#0f172a", accent: "#0284c7" },
  { name: "Rojo Obra", primary: "#991b1b", accent: "#dc2626" },
  { name: "Verde", primary: "#14532d", accent: "#16a34a" },
  { name: "Grafito", primary: "#1e293b", accent: "#64748b" },
];

const SAMPLE_ITEMS = [
  {
    sku: "HER-001",
    name: "Martillo Galponero Cabo Fibra 27mm",
    qty: 2,
    unitPrice: 18125,
  },
  {
    sku: "BUL-001",
    name: 'Tornillo Autoperforante T1 8x1/2" (x100)',
    qty: 1,
    unitPrice: 5600,
  },
];

function optimizeLogoFileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new window.Image();
    img.onload = () => {
      try {
        const MAX_DIM = 600;
        const scale = Math.min(1, MAX_DIM / Math.max(img.width, img.height, 1));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));

        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          throw new Error("No se pudo inicializar el procesador de imagen.");
        }
        ctx.clearRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);

        let dataUrl = canvas.toDataURL("image/png");
        if (dataUrl.length > 450_000) {
          // Si el PNG optimizado sigue pesado, exportar en JPEG liviano con fondo blanco
          ctx.globalCompositeOperation = "destination-over";
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, width, height);
          dataUrl = canvas.toDataURL("image/jpeg", 0.86);
        }
        resolve(dataUrl);
      } catch (err) {
        reject(err);
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("No se pudo leer la imagen seleccionada."));
    };
    img.src = objectUrl;
  });
}

export default function PlantillasPage() {
  const { activeBusiness } = useAuth();
  const [templates, setTemplates] = useState<
    Record<DocumentTemplateKind, DocumentTemplate> | null
  >(null);
  const [activeKind, setActiveKind] = useState<DocumentTemplateKind>("FACTURA");
  const [draft, setDraft] = useState<DocumentTemplate | null>(null);
  const [emitter, setEmitter] = useState<FiscalConfig | null>(null);
  const [previewMode, setPreviewMode] = useState<"A4" | "TICKET">("A4");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "ok" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    const fetchTemplates = async () => {
      try {
        const [list, fiscal] = await Promise.all([
          apiFetch<DocumentTemplate[]>("/document-templates"),
          apiFetch<FiscalConfig>("/fiscal-config").catch(() => null),
        ]);
        if (!active) return;
        const map = {} as Record<DocumentTemplateKind, DocumentTemplate>;
        for (const tpl of list) {
          map[tpl.kind] = tpl;
        }
        setTemplates(map);
        setDraft((prev) => {
          const keepKind = prev?.kind ?? "FACTURA";
          return map[keepKind] ?? map.FACTURA ?? list[0] ?? null;
        });
        setEmitter(fiscal);
      } catch (err) {
        if (!active) return;
        setFeedback({
          type: "error",
          text:
            err instanceof ApiError
              ? err.message
              : "No se pudieron cargar las plantillas.",
        });
      } finally {
        if (active) setLoading(false);
      }
    };
    void fetchTemplates();
    return () => {
      active = false;
    };
  }, [activeBusiness?.id]);

  const handleSelectTab = (kind: DocumentTemplateKind) => {
    setActiveKind(kind);
    setFeedback(null);
    if (templates?.[kind]) {
      setDraft({ ...templates[kind] });
    }
  };

  const updateField = <K extends keyof DocumentTemplate>(
    key: K,
    value: DocumentTemplate[K],
  ) => {
    setDraft((prev) => (prev ? { ...prev, [key]: value } : prev));
  };

  const handleLogoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    if (!file.type.startsWith("image/") && !/\.(png|jpe?g|webp|gif|bmp|svg)$/i.test(file.name)) {
      setFeedback({
        type: "error",
        text: "Seleccioná un archivo de imagen válido (PNG, JPG o WebP).",
      });
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setFeedback({
        type: "error",
        text: "El archivo supera los 10 MB. Elegí una imagen más liviana.",
      });
      return;
    }

    setUploadingLogo(true);
    setFeedback(null);
    try {
      const optimizedDataUrl = await optimizeLogoFileToDataUrl(file);
      const updated = await apiFetch<DocumentTemplate>(
        `/document-templates/${activeKind}`,
        {
          method: "PUT",
          body: JSON.stringify({
            logoDataUrl: optimizedDataUrl,
            showLogo: true,
          }),
        },
      );
      setTemplates((prev) => (prev ? { ...prev, [activeKind]: updated } : prev));
      setDraft((prev) =>
        prev
          ? {
              ...prev,
              logoDataUrl: updated.logoDataUrl,
              showLogo: updated.showLogo,
            }
          : updated,
      );
      setFeedback({
        type: "ok",
        text: `Logo guardado automáticamente en ${activeKind}. Ya sale en PDF A4, Ticket y vista previa.`,
      });
    } catch (err) {
      setFeedback({
        type: "error",
        text:
          err instanceof ApiError
            ? err.message
            : err instanceof Error
              ? err.message
              : "No se pudo guardar el logo.",
      });
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleRemoveLogo = async () => {
    setUploadingLogo(true);
    setFeedback(null);
    try {
      const updated = await apiFetch<DocumentTemplate>(
        `/document-templates/${activeKind}`,
        {
          method: "PUT",
          body: JSON.stringify({ logoDataUrl: null }),
        },
      );
      setTemplates((prev) => (prev ? { ...prev, [activeKind]: updated } : prev));
      setDraft((prev) => (prev ? { ...prev, logoDataUrl: null } : updated));
      setFeedback({
        type: "ok",
        text: `Logo eliminado de la plantilla de ${activeKind}.`,
      });
    } catch (err) {
      setFeedback({
        type: "error",
        text:
          err instanceof ApiError
            ? err.message
            : "No se pudo quitar el logo.",
      });
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleSave = async () => {
    if (!draft) return;
    setSaving(true);
    setFeedback(null);
    try {
      const updated = await apiFetch<DocumentTemplate>(
        `/document-templates/${activeKind}`,
        {
          method: "PUT",
          body: JSON.stringify({
            customTitle: draft.customTitle,
            headerSubtitle: draft.headerSubtitle,
            logoDataUrl: draft.logoDataUrl,
            phone: draft.phone,
            email: draft.email,
            website: draft.website,
            primaryColor: draft.primaryColor,
            accentColor: draft.accentColor,
            showLogo: draft.showLogo,
            showTradeName: draft.showTradeName,
            showSku: draft.showSku,
            showUnitPrice: draft.showUnitPrice,
            showIvaBreakdown: draft.showIvaBreakdown,
            showPaymentMethods: draft.showPaymentMethods,
            showNotes: draft.showNotes,
            showCustomerAddress: draft.showCustomerAddress,
            showSignatureLine: draft.showSignatureLine,
            validityDays: draft.validityDays,
            termsText: draft.termsText,
            footerText: draft.footerText,
            defaultFormat: draft.defaultFormat,
          }),
        },
      );
      setTemplates((prev) => (prev ? { ...prev, [activeKind]: updated } : prev));
      setDraft(updated);
      setFeedback({
        type: "ok",
        text: `Plantilla de ${activeKind} guardada correctamente. Se aplicará en PDF A4, Ticket y vista previa.`,
      });
    } catch (err) {
      setFeedback({
        type: "error",
        text:
          err instanceof ApiError
            ? err.message
            : "Error al guardar la plantilla.",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    setResetting(true);
    setFeedback(null);
    try {
      const restored = await apiFetch<DocumentTemplate>(
        `/document-templates/${activeKind}/reset`,
        { method: "POST" },
      );
      setTemplates((prev) =>
        prev ? { ...prev, [activeKind]: restored } : prev,
      );
      setDraft(restored);
      setFeedback({
        type: "ok",
        text: `Plantilla de ${activeKind} restaurada a valores de fábrica.`,
      });
    } catch (err) {
      setFeedback({
        type: "error",
        text:
          err instanceof ApiError
            ? err.message
            : "Error al restaurar la plantilla.",
      });
    } finally {
      setResetting(false);
    }
  };

  if (loading || !draft) {
    return (
      <div className="mx-auto max-w-7xl rounded-xl border border-zinc-200 bg-white p-8 text-center text-sm text-zinc-600">
        Cargando panel de personalización de comprobantes...
      </div>
    );
  }

  const activeTabMeta = TABS.find((t) => t.kind === activeKind) ?? TABS[0];
  const sampleTotal = SAMPLE_ITEMS.reduce(
    (sum, item) => sum + item.qty * item.unitPrice,
    0,
  );
  const contactLine = [draft.phone, draft.email, draft.website]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      {/* Selector de tipo de comprobante */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-white p-4">
        <div className="flex flex-wrap gap-2">
          {TABS.map((tab) => {
            const selected = tab.kind === activeKind;
            return (
              <button
                key={tab.kind}
                type="button"
                onClick={() => handleSelectTab(tab.kind)}
                className={`inline-flex items-center gap-2 rounded-xl border-2 px-4 py-2.5 text-sm font-bold transition ${
                  selected
                    ? "border-zinc-950 bg-zinc-900 text-white shadow"
                    : "border-zinc-300 bg-zinc-50 text-zinc-800 hover:bg-zinc-100"
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`rounded-md px-2 py-0.5 text-xs font-semibold ${
                    selected
                      ? "bg-amber-400 text-slate-950"
                      : "bg-zinc-200 text-zinc-700"
                  }`}
                >
                  {tab.badge}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={resetting || saving}
            onClick={() => void handleReset()}
            className="inline-flex items-center gap-2 rounded-xl border-2 border-zinc-300 bg-white px-4 py-2.5 text-sm font-semibold text-zinc-800 hover:bg-zinc-100 disabled:opacity-50"
          >
            <RotateCcw className="h-4 w-4" />
            {resetting ? "Restaurando..." : "Restaurar"}
          </button>
          <button
            type="button"
            disabled={saving || resetting}
            onClick={() => void handleSave()}
            className="inline-flex items-center gap-2 rounded-xl bg-zinc-900 px-5 py-2.5 text-sm font-bold text-white hover:bg-zinc-800 disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            {saving ? "Guardando..." : "Guardar cambios"}
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`flex items-center gap-2 rounded-xl border-2 px-4 py-3 text-sm font-medium ${
            feedback.type === "ok"
              ? "border-emerald-500 bg-emerald-50 text-emerald-900"
              : "border-red-500 bg-red-50 text-red-800"
          }`}
        >
          <CheckCircle2 className="h-5 w-5 shrink-0" />
          <span>{feedback.text}</span>
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-12">
        {/* Columna izquierda: Formulario de personalización */}
        <div className="space-y-5 xl:col-span-6">
          {/* Logo y colores */}
          <section className="space-y-4 rounded-xl border border-zinc-200 bg-white p-5">
            <h2 className="flex items-center gap-2 text-base font-bold text-zinc-950">
              <Palette className="h-5 w-5" />
              Identidad visual y colores
            </h2>

            <div className="flex flex-wrap items-center gap-4 rounded-xl border border-zinc-200 bg-zinc-50 p-3">
              {draft.logoDataUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={draft.logoDataUrl}
                  alt="Logo del comprobante"
                  className="h-16 w-16 rounded-lg border border-zinc-300 bg-white object-contain p-1"
                />
              ) : (
                <div className="flex h-16 w-16 items-center justify-center rounded-lg border-2 border-dashed border-zinc-400 bg-white text-zinc-500">
                  <ImageIcon className="h-6 w-6" />
                </div>
              )}

              <div className="flex-1 space-y-1.5">
                <p className="text-xs font-bold text-zinc-800">
                  Logo del negocio (PNG, JPG o WebP — se optimiza y guarda al instante)
                </p>
                <div className="flex flex-wrap gap-2">
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-zinc-800">
                    <Upload className="h-3.5 w-3.5" />
                    {uploadingLogo ? "Guardando logo..." : "Subir logo"}
                    <input
                      type="file"
                      accept="image/*"
                      disabled={uploadingLogo}
                      onChange={(e) => void handleLogoUpload(e)}
                      className="hidden"
                    />
                  </label>
                  {draft.logoDataUrl && (
                    <button
                      type="button"
                      disabled={uploadingLogo}
                      onClick={() => void handleRemoveLogo()}
                      className="inline-flex items-center gap-1 rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Quitar
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-zinc-700">
                  Color principal (encabezado y tabla)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={draft.primaryColor}
                    onChange={(e) => updateField("primaryColor", e.target.value)}
                    className="h-10 w-14 cursor-pointer rounded-lg border border-zinc-300 bg-white p-1"
                  />
                  <input
                    value={draft.primaryColor}
                    onChange={(e) => updateField("primaryColor", e.target.value)}
                    className="w-full rounded-lg border border-zinc-300 px-3 py-2 font-mono text-sm uppercase"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-zinc-700">
                  Color de acento (franja superior)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={draft.accentColor}
                    onChange={(e) => updateField("accentColor", e.target.value)}
                    className="h-10 w-14 cursor-pointer rounded-lg border border-zinc-300 bg-white p-1"
                  />
                  <input
                    value={draft.accentColor}
                    onChange={(e) => updateField("accentColor", e.target.value)}
                    className="w-full rounded-lg border border-zinc-300 px-3 py-2 font-mono text-sm uppercase"
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-zinc-600">
                Paletas rápidas:
              </span>
              {COLOR_PRESETS.map((preset) => (
                <button
                  key={preset.name}
                  type="button"
                  onClick={() => {
                    updateField("primaryColor", preset.primary);
                    updateField("accentColor", preset.accent);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-2.5 py-1 text-xs font-semibold text-zinc-800 hover:bg-zinc-50"
                >
                  <span
                    style={{ backgroundColor: preset.primary }}
                    className="h-3.5 w-3.5 rounded-full border border-zinc-400"
                  />
                  <span
                    style={{ backgroundColor: preset.accent }}
                    className="h-3.5 w-3.5 rounded-full border border-zinc-400"
                  />
                  {preset.name}
                </button>
              ))}
            </div>
          </section>

          {/* Encabezado y contacto */}
          <section className="space-y-3 rounded-xl border border-zinc-200 bg-white p-5">
            <h2 className="text-base font-bold text-zinc-950">
              Encabezado y datos de contacto
            </h2>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-zinc-700">
                  Título personalizado (opcional)
                </label>
                <input
                  value={draft.customTitle ?? ""}
                  onChange={(e) =>
                    updateField("customTitle", e.target.value || null)
                  }
                  placeholder={activeTabMeta.sampleTitle}
                  className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-zinc-700">
                  Formato de impresión por defecto
                </label>
                <select
                  value={draft.defaultFormat}
                  onChange={(e) =>
                    updateField(
                      "defaultFormat",
                      e.target.value as DocumentTemplate["defaultFormat"],
                    )
                  }
                  className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="A4">Hoja A4</option>
                  <option value="TICKET_80">Ticket Térmico 80mm</option>
                  <option value="TICKET_58">Ticket Térmico 58mm</option>
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-zinc-700">
                Subtítulo / Eslogan en encabezado
              </label>
              <input
                value={draft.headerSubtitle ?? ""}
                onChange={(e) =>
                  updateField("headerSubtitle", e.target.value || null)
                }
                placeholder="Ej: Mi Comercio · Atención personalizada y envíos"
                className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-bold text-zinc-700">
                  Teléfono / WhatsApp
                </label>
                <input
                  value={draft.phone ?? ""}
                  onChange={(e) => updateField("phone", e.target.value || null)}
                  placeholder="11-5555-1234"
                  className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-zinc-700">
                  Email
                </label>
                <input
                  value={draft.email ?? ""}
                  onChange={(e) => updateField("email", e.target.value || null)}
                  placeholder="ventas@local.com"
                  className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-zinc-700">
                  Web / Instagram
                </label>
                <input
                  value={draft.website ?? ""}
                  onChange={(e) =>
                    updateField("website", e.target.value || null)
                  }
                  placeholder="@micomercio"
                  className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
          </section>

          {/* Opciones visibles + Validez + Pie */}
          <section className="space-y-4 rounded-xl border border-zinc-200 bg-white p-5">
            <h2 className="text-base font-bold text-zinc-950">
              Secciones visibles y textos al pie
            </h2>

            <div className="grid gap-2.5 sm:grid-cols-2">
              {(
                [
                  ["showLogo", "Mostrar logo"],
                  ["showTradeName", "Mostrar nombre de fantasía"],
                  ["showSku", "Mostrar código SKU"],
                  ["showUnitPrice", "Mostrar precio unitario"],
                  ["showIvaBreakdown", "Mostrar desglose de IVA"],
                  ["showPaymentMethods", "Mostrar medios de pago"],
                  ["showNotes", "Mostrar observaciones"],
                  ["showCustomerAddress", "Mostrar domicilio del cliente"],
                  ["showSignatureLine", "Mostrar línea de firma (Recibí conforme)"],
                ] as const
              ).map(([field, label]) => (
                <label
                  key={field}
                  className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs font-semibold text-zinc-900 hover:bg-zinc-100"
                >
                  <input
                    type="checkbox"
                    checked={Boolean(draft[field])}
                    onChange={(e) => updateField(field, e.target.checked)}
                    className="h-4 w-4 accent-zinc-900"
                  />
                  <span>{label}</span>
                </label>
              ))}
            </div>

            {activeKind === "PRESUPUESTO" && (
              <div>
                <label className="mb-1 block text-xs font-bold text-zinc-700">
                  Validez del presupuesto (días)
                </label>
                <input
                  type="number"
                  min={1}
                  max={365}
                  value={draft.validityDays ?? ""}
                  onChange={(e) =>
                    updateField(
                      "validityDays",
                      e.target.value ? Number(e.target.value) : null,
                    )
                  }
                  placeholder="Ej: 15"
                  className="w-36 rounded-lg border border-zinc-300 px-3 py-2 text-sm font-bold"
                />
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-bold text-zinc-700">
                Condiciones / Leyenda legal
              </label>
              <textarea
                rows={2}
                value={draft.termsText ?? ""}
                onChange={(e) =>
                  updateField("termsText", e.target.value || null)
                }
                placeholder="Ej: Documento no válido como factura. Precios sujetos a modificación sin previo aviso."
                className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-zinc-700">
                Pie de página (agradecimiento, Alias / CBU, horarios)
              </label>
              <textarea
                rows={2}
                value={draft.footerText ?? ""}
                onChange={(e) =>
                  updateField("footerText", e.target.value || null)
                }
                placeholder="Ej: ¡Gracias por su compra! Alias transferencia: MICOMERCIO.MP"
                className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
              />
            </div>
          </section>
        </div>

        {/* Columna derecha: Vista previa en vivo */}
        <div className="min-w-0 xl:col-span-6">
          <div className="space-y-3 rounded-xl border border-zinc-200 bg-white p-4 sm:p-5 xl:sticky xl:top-24">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 pb-3">
              <div>
                <h2 className="text-base font-bold text-zinc-950">
                  Vista previa en vivo ({activeTabMeta.label})
                </h2>
                <p className="text-xs text-zinc-600">
                  Así saldrá al imprimir o descargar PDF.
                </p>
              </div>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => setPreviewMode("A4")}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold ${
                    previewMode === "A4"
                      ? "bg-zinc-900 text-white"
                      : "bg-zinc-100 text-zinc-800"
                  }`}
                >
                  Vista A4
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewMode("TICKET")}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold ${
                    previewMode === "TICKET"
                      ? "bg-zinc-900 text-white"
                      : "bg-zinc-100 text-zinc-800"
                  }`}
                >
                  Vista Ticket
                </button>
              </div>
            </div>

            <div className="overflow-x-auto rounded-xl bg-slate-100 p-2.5 sm:p-4">
              <div
                style={{ borderColor: draft.primaryColor }}
                className={`mx-auto overflow-hidden rounded-lg border-2 bg-white shadow-md ${
                  previewMode === "TICKET"
                    ? "max-w-[330px] text-xs"
                    : "min-w-[460px] w-full text-xs"
                }`}
              >
                <div
                  style={{ backgroundColor: draft.accentColor }}
                  className="h-2 w-full"
                />

                <div className="p-4">
                  {/* Encabezado */}
                  {previewMode === "A4" ? (
                    <div
                      style={{ borderColor: draft.primaryColor }}
                      className="relative mb-3 grid grid-cols-2 rounded-md border-2"
                    >
                      {/* Recuadro central Letra + Código */}
                      <div
                        style={{ backgroundColor: draft.primaryColor }}
                        className="absolute top-0 left-1/2 z-10 flex h-14 w-14 -translate-x-1/2 flex-col items-center justify-center rounded-b-md text-white shadow"
                      >
                        <span className="text-xl font-extrabold leading-none">
                          {activeTabMeta.sampleLetter}
                        </span>
                        <span className="mt-0.5 text-[9px] font-bold tracking-wide">
                          {activeTabMeta.sampleCode}
                        </span>
                      </div>

                      {/* Mitad izquierda: Emisor */}
                      <div
                        style={{ borderColor: draft.primaryColor }}
                        className="flex flex-col justify-between border-r p-3.5 pr-9"
                      >
                        <div className="flex items-start gap-2.5">
                          {draft.showLogo && draft.logoDataUrl && (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={draft.logoDataUrl}
                              alt="Logo preview"
                              className="h-12 w-12 shrink-0 rounded object-contain"
                            />
                          )}
                          <div className="min-w-0">
                            <p
                              style={{ color: draft.primaryColor }}
                              className="text-sm font-extrabold leading-snug"
                            >
                              {draft.showTradeName
                                ? emitter?.tradeName ||
                                  emitter?.businessName ||
                                  "Ferretería Central"
                                : emitter?.businessName ||
                                  "Ferretería Demo S.R.L."}
                            </p>
                            {draft.headerSubtitle && (
                              <p className="mt-0.5 text-[11px] text-zinc-600">
                                {draft.headerSubtitle}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="mt-3 space-y-0.5 border-t border-zinc-200 pt-2 text-[11px] text-zinc-700">
                          <p>
                            <span className="font-bold text-zinc-900">
                              Razón Social:
                            </span>{" "}
                            {emitter?.businessName || "Ferretería Demo S.R.L."}
                          </p>
                          <p>
                            <span className="font-bold text-zinc-900">
                              Domicilio:
                            </span>{" "}
                            {emitter?.fiscalAddress || "Av. San Martín 1234"}
                          </p>
                          <p>
                            <span className="font-bold text-zinc-900">
                              Cond. IVA:
                            </span>{" "}
                            {(
                              emitter?.ivaCondition || "MONOTRIBUTISTA"
                            ).replace(/_/g, " ")}
                          </p>
                          {contactLine && (
                            <p className="pt-0.5 text-zinc-500">{contactLine}</p>
                          )}
                        </div>
                      </div>

                      {/* Mitad derecha: Datos del comprobante */}
                      <div className="flex flex-col justify-between p-3.5 pl-9">
                        <div>
                          <p
                            style={{ color: draft.primaryColor }}
                            className="text-sm font-extrabold uppercase leading-snug"
                          >
                            {draft.customTitle || activeTabMeta.sampleTitle}
                          </p>
                          <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-0.5 font-mono text-xs text-zinc-900">
                            <span>
                              <strong>PV:</strong> 0001
                            </span>
                            <span>
                              <strong>Comp. Nro:</strong> 00000042
                            </span>
                          </div>
                          <p className="mt-1 text-[11px] text-zinc-700">
                            <strong className="text-zinc-900">
                              Fecha de Emisión:
                            </strong>{" "}
                            22/12/2026
                          </p>
                        </div>

                        <div className="mt-3 space-y-0.5 border-t border-zinc-200 pt-2 text-[11px] text-zinc-700">
                          <p>
                            <strong className="text-zinc-900">CUIT:</strong>{" "}
                            {emitter?.cuit || "20-41119151-7"}
                          </p>
                          <p>
                            <strong className="text-zinc-900">
                              Ingresos Brutos:
                            </strong>{" "}
                            {emitter?.grossIncomeNumber || "—"}
                          </p>
                          <p>
                            <strong className="text-zinc-900">
                              Inicio de Act.:
                            </strong>{" "}
                            01/01/2024
                          </p>
                          {draft.validityDays ? (
                            <p
                              style={{ color: draft.primaryColor }}
                              className="pt-0.5 font-bold"
                            >
                              Validez: {draft.validityDays} días
                            </p>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div
                      style={{ borderColor: draft.primaryColor }}
                      className="border-b-2 pb-3 text-center"
                    >
                      <div className="mb-2">
                        {draft.showLogo && draft.logoDataUrl && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={draft.logoDataUrl}
                            alt="Logo preview"
                            className="mx-auto mb-2 max-h-24 w-auto max-w-[75%] object-contain grayscale contrast-150"
                          />
                        )}
                        <p
                          style={{ color: draft.primaryColor }}
                          className="text-sm font-extrabold"
                        >
                          {draft.showTradeName
                            ? emitter?.tradeName ||
                              emitter?.businessName ||
                              "Ferretería Central"
                            : emitter?.businessName || "Ferretería Demo S.R.L."}
                        </p>
                        {draft.headerSubtitle && (
                          <p className="text-xs text-zinc-600">
                            {draft.headerSubtitle}
                          </p>
                        )}
                        <p className="text-xs text-zinc-600">
                          {emitter?.fiscalAddress || "Av. San Martín 1234"}
                        </p>
                        {contactLine && (
                          <p className="text-xs text-zinc-500">{contactLine}</p>
                        )}
                      </div>
                      <div className="border-t border-dashed border-zinc-300 pt-2">
                        <p
                          style={{ color: draft.primaryColor }}
                          className="text-sm font-extrabold uppercase"
                        >
                          {draft.customTitle || activeTabMeta.sampleTitle}
                        </p>
                        <p className="font-mono font-bold text-zinc-900">
                          N° 0001-00000042
                        </p>
                        <p className="text-xs text-zinc-600">
                          Fecha: 22/12/2026
                        </p>
                        <p className="text-xs text-zinc-600">
                          CUIT: {emitter?.cuit || "20-41119151-7"}
                        </p>
                        {draft.validityDays ? (
                          <p
                            style={{ color: draft.primaryColor }}
                            className="mt-0.5 text-xs font-bold"
                          >
                            Validez: {draft.validityDays} días
                          </p>
                        ) : null}
                      </div>
                    </div>
                  )}

                  {/* Cliente */}
                  <div className="border-b border-dashed border-zinc-300 py-2.5 text-xs">
                    <p className="font-bold text-zinc-900">
                      Cliente: Juan Pérez
                    </p>
                    <p className="text-zinc-600">
                      Consumidor Final · DNI 34.567.890
                    </p>
                    {draft.showCustomerAddress && (
                      <p className="text-zinc-600">
                        Domicilio: Av. Rivadavia 5820, CABA
                      </p>
                    )}
                  </div>

                  {/* Items */}
                  <div className="py-2.5">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr
                          style={{
                            backgroundColor: draft.primaryColor,
                            color: "#ffffff",
                          }}
                        >
                          <th className="px-2 py-1.5">Producto</th>
                          <th className="px-2 py-1.5 text-right">Cant</th>
                          <th className="px-2 py-1.5 text-right">Subtotal</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-200">
                        {SAMPLE_ITEMS.map((item) => (
                          <tr key={item.sku}>
                            <td className="py-1.5 pr-2">
                              <p className="font-semibold text-zinc-900">
                                {item.name}
                              </p>
                              {(draft.showSku || draft.showUnitPrice) && (
                                <p className="text-xs text-zinc-500">
                                  {[
                                    draft.showSku ? item.sku : null,
                                    draft.showUnitPrice
                                      ? `${formatARS(item.unitPrice)} c/u`
                                      : null,
                                  ]
                                    .filter(Boolean)
                                    .join(" · ")}
                                </p>
                              )}
                            </td>
                            <td className="py-1.5 text-right">{item.qty}</td>
                            <td className="py-1.5 text-right font-bold">
                              {formatARS(item.qty * item.unitPrice)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Totales */}
                  <div
                    style={{ borderColor: draft.primaryColor }}
                    className="border-t-2 pt-2.5"
                  >
                    {draft.showIvaBreakdown && activeKind === "FACTURA" && (
                      <div className="mb-1 flex justify-between text-xs text-zinc-600">
                        <span>Neto + IVA incluido</span>
                        <span>{formatARS(sampleTotal)}</span>
                      </div>
                    )}
                    <div
                      style={{ color: draft.primaryColor }}
                      className="flex justify-between text-base font-extrabold"
                    >
                      <span>TOTAL</span>
                      <span>{formatARS(sampleTotal)}</span>
                    </div>
                    {draft.showPaymentMethods && (
                      <p className="mt-1 text-xs text-zinc-600">
                        Pago: EFECTIVO ({formatARS(sampleTotal)})
                      </p>
                    )}
                    {draft.showNotes && (
                      <p className="mt-0.5 text-xs text-zinc-600">
                        Obs: Retira por mostrador
                      </p>
                    )}
                  </div>

                  {draft.showSignatureLine && (
                    <div className="mt-5 grid grid-cols-3 gap-3 pt-4 text-center text-xs text-zinc-600">
                      <div className="border-t border-zinc-500 pt-1">
                        Firma conforme
                      </div>
                      <div className="border-t border-zinc-500 pt-1">
                        Aclaración
                      </div>
                      <div className="border-t border-zinc-500 pt-1">
                        DNI / Fecha
                      </div>
                    </div>
                  )}

                  {activeKind === "FACTURA" && (
                    <div className="mt-3 rounded-lg border border-zinc-300 bg-zinc-50 p-2.5 text-xs">
                      <p className="font-mono font-bold text-zinc-900">
                        CAE: 76519823451234 · Vto: 01/01/2027
                      </p>
                      <p className="text-zinc-600">
                        Código QR oficial ARCA incluido al emitir
                      </p>
                    </div>
                  )}

                  {draft.termsText && (
                    <p className="mt-3 text-center text-xs text-zinc-600">
                      {draft.termsText}
                    </p>
                  )}

                  {draft.footerText && (
                    <p
                      style={{ color: draft.primaryColor }}
                      className="mt-2 text-center text-xs font-extrabold"
                    >
                      {draft.footerText}
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
