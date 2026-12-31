"use client";

import { useState, type ChangeEvent, type FormEvent } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  Image as ImageIcon,
  Palette,
  Plus,
  Sparkles,
  Store,
  Trash2,
  Upload,
  UserPlus,
  X,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { ApiError } from "@/lib/api-client";

type Step = 1 | 2 | 3;

const COLOR_PRESETS = [
  { name: "Clásico", primary: "#18181b", accent: "#f59e0b" },
  { name: "Azul Pro", primary: "#0f172a", accent: "#0284c7" },
  { name: "Rojo Obra", primary: "#991b1b", accent: "#dc2626" },
  { name: "Verde Agro", primary: "#14532d", accent: "#16a34a" },
  { name: "Grafito", primary: "#1e293b", accent: "#64748b" },
] as const;

const CATEGORY_PRESETS: Array<{ label: string; items: string[] }> = [
  {
    label: "Ferretería",
    items: [
      "Herramientas Manuales",
      "Herramientas Eléctricas",
      "Bulonería y Fijaciones",
      "Electricidad",
      "Plomería y Sanitarios",
      "Pinturería",
    ],
  },
  {
    label: "Agro / Repuestos",
    items: [
      "Repuestos Agrícolas",
      "Bulonería Pesada",
      "Lubricantes y Filtros",
      "Correas y Rodamientos",
      "Herramientas",
      "Hidráulica",
    ],
  },
  {
    label: "Librería / Papelería",
    items: [
      "Librería Escolar",
      "Oficina y Comercial",
      "Papelería y Resmas",
      "Artística",
      "Regalería",
    ],
  },
  {
    label: "Comercio General",
    items: ["General", "Ofertas", "Accesorios", "Insumos"],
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

export default function RegistroPage() {
  const { register } = useAuth();
  const [step, setStep] = useState<Step>(1);

  // Paso 1: Cuenta de acceso
  const [fullName, setFullName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  // Paso 2: Comercio y datos fiscales
  const [businessName, setBusinessName] = useState("");
  const [tradeName, setTradeName] = useState("");
  const [cuit, setCuit] = useState("");
  const [ivaCondition, setIvaCondition] = useState<
    "MONOTRIBUTISTA" | "RESPONSABLE_INSCRIPTO"
  >("MONOTRIBUTISTA");
  const [fiscalAddress, setFiscalAddress] = useState("");
  const [pointOfSale, setPointOfSale] = useState("1");
  const [grossIncomeNumber, setGrossIncomeNumber] = useState("");
  const [activityStartDate, setActivityStartDate] = useState("");
  const [phone, setPhone] = useState("");
  const [website, setWebsite] = useState("");

  // Paso 3: Preconfiguración operativa y visual
  const [arcaEnvironment, setArcaEnvironment] = useState<
    "MOCK" | "HOMOLOGACION" | "PRODUCCION"
  >("MOCK");
  const [allowNegativeStock, setAllowNegativeStock] = useState(false);
  const [defaultFormat, setDefaultFormat] = useState<
    "TICKET_80" | "TICKET_58" | "A4"
  >("TICKET_80");
  const [primaryColor, setPrimaryColor] = useState("#18181b");
  const [accentColor, setAccentColor] = useState("#f59e0b");
  const [footerText, setFooterText] = useState("¡Gracias por su compra!");
  const [logoDataUrl, setLogoDataUrl] = useState<string | null>(null);
  const [processingLogo, setProcessingLogo] = useState(false);
  const [categories, setCategories] = useState<string[]>([
    "Herramientas Manuales",
    "Bulonería y Fijaciones",
    "Electricidad",
  ]);
  const [customCategory, setCustomCategory] = useState("");

  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const validateStep = (targetStep: Step): string | null => {
    if (targetStep === 1) {
      if (fullName.trim().length < 2) {
        return "Ingresá tu nombre y apellido (mínimo 2 caracteres).";
      }
      if (!/^[a-zA-Z0-9._-]{3,40}$/.test(username.trim())) {
        return "El usuario debe tener entre 3 y 40 caracteres (letras, números, punto, guión o guión bajo, sin espacios).";
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
        return "Ingresá un email válido.";
      }
      if (password.length < 6) {
        return "La contraseña debe tener al menos 6 caracteres.";
      }
      if (password !== confirmPassword) {
        return "Las contraseñas no coinciden.";
      }
    }

    if (targetStep === 2) {
      if (businessName.trim().length < 2) {
        return "Ingresá la razón social o nombre del comercio.";
      }
      const cuitDigits = cuit.replace(/\D/g, "");
      if (cuitDigits.length !== 11) {
        return "El CUIT debe tener exactamente 11 dígitos (podés escribirlo con o sin guiones).";
      }
      if (fiscalAddress.trim().length < 3) {
        return "Ingresá el domicilio fiscal del comercio.";
      }
      const pv = Number(pointOfSale);
      if (!Number.isInteger(pv) || pv < 1 || pv > 99999) {
        return "El Punto de Venta debe ser un número entre 1 y 99999.";
      }
    }

    return null;
  };

  const handleNext = () => {
    const validationError = validateStep(step);
    if (validationError) {
      setError(validationError);
      return;
    }
    setError(null);
    setStep((prev) => (prev < 3 ? ((prev + 1) as Step) : prev));
  };

  const handleGoToStep = (dest: Step) => {
    if (dest < step) {
      setError(null);
      setStep(dest);
      return;
    }
    for (let s = step; s < dest; s += 1) {
      const err = validateStep(s as Step);
      if (err) {
        setError(err);
        return;
      }
    }
    setError(null);
    setStep(dest);
  };

  const handleLogoChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (
      !file.type.startsWith("image/") &&
      !/\.(png|jpe?g|webp|gif|bmp|svg)$/i.test(file.name)
    ) {
      setError("Seleccioná una imagen válida (PNG, JPG o WebP).");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError("La imagen supera los 10 MB.");
      return;
    }
    setProcessingLogo(true);
    setError(null);
    try {
      const dataUrl = await optimizeLogoFileToDataUrl(file);
      setLogoDataUrl(dataUrl);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudo procesar el logo.",
      );
    } finally {
      setProcessingLogo(false);
    }
  };

  const handleAddCategory = () => {
    const trimmed = customCategory.trim();
    if (!trimmed) return;
    if (categories.length >= 25) {
      setError("Podés preconfigurar hasta 25 categorías iniciales.");
      return;
    }
    if (!categories.some((c) => c.toLowerCase() === trimmed.toLowerCase())) {
      setCategories((prev) => [...prev, trimmed]);
    }
    setCustomCategory("");
    setError(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const err1 = validateStep(1);
    if (err1) {
      setStep(1);
      setError(err1);
      return;
    }
    const err2 = validateStep(2);
    if (err2) {
      setStep(2);
      setError(err2);
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await register({
        fullName: fullName.trim(),
        username: username.trim().toLowerCase(),
        email: email.trim().toLowerCase(),
        password,
        businessName: businessName.trim(),
        tradeName: tradeName.trim() || undefined,
        cuit: cuit.replace(/\D/g, ""),
        ivaCondition,
        fiscalAddress: fiscalAddress.trim(),
        pointOfSale: Number(pointOfSale) || 1,
        grossIncomeNumber: grossIncomeNumber.trim() || undefined,
        activityStartDate: activityStartDate || undefined,
        phone: phone.trim() || undefined,
        website: website.trim() || undefined,
        arcaEnvironment,
        allowNegativeStock,
        defaultFormat,
        primaryColor,
        accentColor,
        footerText: footerText.trim() || undefined,
        logoDataUrl: logoDataUrl || undefined,
        initialCategories: categories,
      });
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "No se pudo completar el registro. Verificá la conexión con el servidor.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const stepsMeta = [
    { num: 1 as Step, title: "Cuenta", subtitle: "Usuario y clave" },
    { num: 2 as Step, title: "Comercio y ARCA", subtitle: "Datos fiscales" },
    { num: 3 as Step, title: "Preconfiguración", subtitle: "Diseño y rubros" },
  ];

  return (
    <div className="min-h-dvh bg-slate-200 px-3 py-5 sm:px-6 sm:py-8">
      <div className="mx-auto w-full max-w-4xl space-y-5">
        {/* Encabezado */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-slate-700 bg-slate-950 px-4 py-4 text-white shadow-lg sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-400 text-slate-950 shadow">
              <Store className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-lg font-extrabold tracking-tight sm:text-xl">
                Alta de Comercio en CajaClara
              </h1>
              <p className="text-xs font-medium text-amber-300">
                Completá tus datos una sola vez y dejá tu sistema 100% preconfigurado
              </p>
            </div>
          </div>

          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 rounded-xl border-2 border-slate-600 bg-slate-900 px-3.5 py-2 text-xs font-bold text-slate-100 hover:border-amber-400 hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            Ya tengo cuenta
          </Link>
        </div>

        {/* Barra de pasos */}
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          {stepsMeta.map((s) => {
            const isCurrent = step === s.num;
            const isDone = step > s.num;
            return (
              <button
                key={s.num}
                type="button"
                onClick={() => handleGoToStep(s.num)}
                className={`flex items-center gap-2 rounded-xl border-2 px-2.5 py-2.5 text-left transition sm:gap-3 sm:px-4 sm:py-3 ${
                  isCurrent
                    ? "border-slate-950 bg-slate-900 text-white shadow"
                    : isDone
                      ? "border-emerald-600 bg-emerald-50 text-emerald-950"
                      : "border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-50"
                }`}
              >
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-extrabold ${
                    isCurrent
                      ? "bg-amber-400 text-slate-950"
                      : isDone
                        ? "bg-emerald-600 text-white"
                        : "bg-zinc-200 text-zinc-700"
                  }`}
                >
                  {isDone ? <Check className="h-4 w-4" /> : s.num}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-xs font-extrabold sm:text-sm">
                    {s.title}
                  </p>
                  <p
                    className={`hidden truncate text-[11px] sm:block ${
                      isCurrent ? "text-slate-300" : "text-zinc-500"
                    }`}
                  >
                    {s.subtitle}
                  </p>
                </div>
              </button>
            );
          })}
        </div>

        {/* Formulario */}
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border-2 border-slate-500 bg-white p-4 shadow-lg sm:p-7"
        >
          {error && (
            <div className="mb-5 rounded-xl border-2 border-red-400 bg-red-50 px-4 py-3 text-xs font-bold text-red-800">
              {error}
            </div>
          )}

          {/* PASO 1: CUENTA */}
          {step === 1 && (
            <div className="space-y-4">
              <div className="flex items-center gap-2 border-b border-zinc-200 pb-3">
                <UserPlus className="h-5 w-5 text-zinc-800" />
                <div>
                  <h2 className="text-base font-extrabold text-zinc-950">
                    1. Datos de tu cuenta de acceso
                  </h2>
                  <p className="text-xs text-zinc-600">
                    Con estos datos vas a ingresar a tu comercio aislado.
                  </p>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-zinc-800">
                    Nombre y apellido / Responsable *
                  </label>
                  <input
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Ingresá tu nombre y apellido"
                    className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-950"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-zinc-800">
                    Nombre de usuario (para iniciar sesión) *
                  </label>
                  <input
                    required
                    value={username}
                    onChange={(e) =>
                      setUsername(e.target.value.replace(/\s+/g, ""))
                    }
                    placeholder="mi_comercio"
                    className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 font-mono text-sm lowercase text-zinc-950"
                  />
                  <p className="mt-1 text-[11px] text-zinc-500">
                    Sin espacios. Letras, números, punto o guión.
                  </p>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-zinc-800">
                  Correo electrónico *
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="correo@ejemplo.com"
                  className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-950"
                />
                <p className="mt-1 text-[11px] text-zinc-500">
                  También se preconfigura como email de contacto en tus comprobantes.
                </p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-zinc-800">
                    Contraseña * (mín. 6 caracteres)
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-950"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-zinc-800">
                    Confirmar contraseña *
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-950"
                  />
                </div>
              </div>
            </div>
          )}

          {/* PASO 2: COMERCIO Y DATOS FISCALES */}
          {step === 2 && (
            <div className="space-y-4">
              <div className="flex items-center gap-2 border-b border-zinc-200 pb-3">
                <Building2 className="h-5 w-5 text-zinc-800" />
                <div>
                  <h2 className="text-base font-extrabold text-zinc-950">
                    2. Datos del comercio y perfil fiscal ARCA
                  </h2>
                  <p className="text-xs text-zinc-600">
                    Estos datos quedan precargados en tu perfil AFIP/ARCA, facturas, remitos y presupuestos.
                  </p>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-zinc-800">
                    Razón social / Titular fiscal *
                  </label>
                  <input
                    required
                    value={businessName}
                    onChange={(e) => setBusinessName(e.target.value)}
                    placeholder="Nombre legal o titular del comercio"
                    className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-950"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-zinc-800">
                    Nombre de fantasía / local (opcional)
                  </label>
                  <input
                    value={tradeName}
                    onChange={(e) => setTradeName(e.target.value)}
                    placeholder="Nombre comercial del local"
                    className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-950"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-zinc-800">
                    CUIT (11 dígitos) *
                  </label>
                  <input
                    required
                    value={cuit}
                    onChange={(e) => setCuit(e.target.value)}
                    placeholder="XX-XXXXXXXX-X"
                    className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 font-mono text-sm text-zinc-950"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-zinc-800">
                    Condición frente al IVA *
                  </label>
                  <select
                    value={ivaCondition}
                    onChange={(e) =>
                      setIvaCondition(
                        e.target.value as
                          | "MONOTRIBUTISTA"
                          | "RESPONSABLE_INSCRIPTO",
                      )
                    }
                    className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-950"
                  >
                    <option value="MONOTRIBUTISTA">
                      Monotributista (Factura C)
                    </option>
                    <option value="RESPONSABLE_INSCRIPTO">
                      Responsable Inscripto (A / B)
                    </option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-zinc-800">
                    Punto de Venta ARCA *
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={99999}
                    required
                    value={pointOfSale}
                    onChange={(e) => setPointOfSale(e.target.value)}
                    className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 font-mono text-sm text-zinc-950"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-zinc-800">
                  Domicilio fiscal / dirección del local *
                </label>
                <input
                  required
                  value={fiscalAddress}
                  onChange={(e) => setFiscalAddress(e.target.value)}
                  placeholder="Calle, número, localidad y provincia"
                  className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-950"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label className="mb-1 block text-xs font-bold text-zinc-800">
                    Ingresos Brutos (IIBB)
                  </label>
                  <input
                    value={grossIncomeNumber}
                    onChange={(e) => setGrossIncomeNumber(e.target.value)}
                    placeholder="Número de IIBB (opcional)"
                    className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-950"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-zinc-800">
                    Inicio de actividades
                  </label>
                  <input
                    type="date"
                    value={activityStartDate}
                    onChange={(e) => setActivityStartDate(e.target.value)}
                    className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-950"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-zinc-800">
                    Teléfono / WhatsApp
                  </label>
                  <input
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="Número de teléfono o WhatsApp"
                    className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-950"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-zinc-800">
                    Web / Instagram
                  </label>
                  <input
                    value={website}
                    onChange={(e) => setWebsite(e.target.value)}
                    placeholder="Sitio web o usuario de red social"
                    className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-950"
                  />
                </div>
              </div>
            </div>
          )}

          {/* PASO 3: PRECONFIGURACIÓN OPERATIVA Y VISUAL */}
          {step === 3 && (
            <div className="space-y-5">
              <div className="flex items-center gap-2 border-b border-zinc-200 pb-3">
                <Sparkles className="h-5 w-5 text-amber-600" />
                <div>
                  <h2 className="text-base font-extrabold text-zinc-950">
                    3. Preconfiguración de impresión, diseño y rubros
                  </h2>
                  <p className="text-xs text-zinc-600">
                    Todo esto se guarda automáticamente y después podés editarlo cuando quieras.
                  </p>
                </div>
              </div>

              {/* Operación e impresión */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-zinc-800">
                    Formato de impresión por defecto
                  </label>
                  <select
                    value={defaultFormat}
                    onChange={(e) =>
                      setDefaultFormat(
                        e.target.value as "TICKET_80" | "TICKET_58" | "A4",
                      )
                    }
                    className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-950"
                  >
                    <option value="TICKET_80">Ticket Térmico 80mm</option>
                    <option value="TICKET_58">Ticket Térmico 58mm</option>
                    <option value="A4">Hoja A4</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-zinc-800">
                    Ambiente ARCA inicial
                  </label>
                  <select
                    value={arcaEnvironment}
                    onChange={(e) =>
                      setArcaEnvironment(
                        e.target.value as
                          | "MOCK"
                          | "HOMOLOGACION"
                          | "PRODUCCION",
                      )
                    }
                    className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-950"
                  >
                    <option value="MOCK">
                      MOCK — Simulado (recomendado para empezar ya)
                    </option>
                    <option value="HOMOLOGACION">
                      HOMOLOGACIÓN — Testing oficial ARCA (requiere cert.)
                    </option>
                    <option value="PRODUCCION">
                      PRODUCCIÓN — Facturación real (requiere cert.)
                    </option>
                  </select>
                </div>
              </div>

              <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-xs font-semibold text-zinc-800">
                <input
                  type="checkbox"
                  checked={allowNegativeStock}
                  onChange={(e) => setAllowNegativeStock(e.target.checked)}
                  className="h-4 w-4 accent-zinc-900"
                />
                Permitir vender en mostrador aunque el stock llegue a negativo
              </label>

              {/* Logo y colores */}
              <div className="space-y-3 rounded-xl border border-zinc-200 bg-zinc-50 p-4">
                <p className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wide text-zinc-800">
                  <Palette className="h-4 w-4" />
                  Logo y colores de tus comprobantes
                </p>

                <div className="flex flex-wrap items-center gap-3">
                  {logoDataUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={logoDataUrl}
                      alt="Logo previsualización"
                      className="h-14 w-14 rounded-lg border border-zinc-300 bg-white object-contain p-1"
                    />
                  ) : (
                    <div className="flex h-14 w-14 items-center justify-center rounded-lg border-2 border-dashed border-zinc-400 bg-white text-zinc-400">
                      <ImageIcon className="h-5 w-5" />
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-zinc-800">
                      <Upload className="h-3.5 w-3.5" />
                      {processingLogo ? "Procesando..." : "Subir logo (opcional)"}
                      <input
                        type="file"
                        accept="image/*"
                        disabled={processingLogo}
                        onChange={(e) => void handleLogoChange(e)}
                        className="hidden"
                      />
                    </label>
                    {logoDataUrl && (
                      <button
                        type="button"
                        onClick={() => setLogoDataUrl(null)}
                        className="inline-flex items-center gap-1 rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Quitar
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold text-zinc-600">
                    Paleta:
                  </span>
                  {COLOR_PRESETS.map((preset) => (
                    <button
                      key={preset.name}
                      type="button"
                      onClick={() => {
                        setPrimaryColor(preset.primary);
                        setAccentColor(preset.accent);
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold ${
                        primaryColor === preset.primary &&
                        accentColor === preset.accent
                          ? "border-zinc-950 bg-zinc-900 text-white"
                          : "border-zinc-300 bg-white text-zinc-800 hover:bg-zinc-100"
                      }`}
                    >
                      <span
                        style={{ backgroundColor: preset.primary }}
                        className="h-3 w-3 rounded-full border border-white/60"
                      />
                      <span
                        style={{ backgroundColor: preset.accent }}
                        className="h-3 w-3 rounded-full border border-white/60"
                      />
                      {preset.name}
                    </button>
                  ))}
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-zinc-700">
                    Pie de comprobante (agradecimiento, Alias / CBU, horarios)
                  </label>
                  <input
                    value={footerText}
                    onChange={(e) => setFooterText(e.target.value)}
                    placeholder="Mensaje de cierre, horarios o datos de pago"
                    className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-950"
                  />
                </div>
              </div>

              {/* Categorías iniciales */}
              <div className="space-y-3 rounded-xl border border-zinc-200 bg-zinc-50 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-extrabold uppercase tracking-wide text-zinc-800">
                    Rubros / Categorías iniciales del catálogo
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {CATEGORY_PRESETS.map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => setCategories([...preset.items])}
                        className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1 text-xs font-semibold text-zinc-800 hover:bg-zinc-900 hover:text-white"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {categories.map((cat) => (
                    <span
                      key={cat}
                      className="inline-flex items-center gap-1 rounded-full bg-slate-900 px-3 py-1 text-xs font-bold text-white"
                    >
                      {cat}
                      <button
                        type="button"
                        aria-label={`Quitar ${cat}`}
                        onClick={() =>
                          setCategories((prev) => prev.filter((c) => c !== cat))
                        }
                        className="rounded-full p-0.5 hover:bg-white/20"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                  {categories.length === 0 && (
                    <span className="text-xs text-zinc-500">
                      Sin categorías predefinidas (podrás crearlas luego).
                    </span>
                  )}
                </div>

                <div className="flex gap-2">
                  <input
                    value={customCategory}
                    onChange={(e) => setCustomCategory(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleAddCategory();
                      }
                    }}
                    placeholder="Escribir nombre de otro rubro..."
                    className="min-w-0 flex-1 rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={handleAddCategory}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-zinc-800"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Sumar
                  </button>
                </div>
              </div>

              {/* Resumen final de preconfiguración */}
              <div className="rounded-xl border-2 border-emerald-500 bg-emerald-50 p-4 text-xs text-emerald-950">
                <p className="mb-1.5 flex items-center gap-1.5 font-extrabold uppercase">
                  <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                  Qué queda preconfigurado al instante
                </p>
                <ul className="grid gap-1 sm:grid-cols-2">
                  <li>
                    • Comercio aislado: <strong>{tradeName || businessName}</strong>
                  </li>
                  <li>
                    • Perfil ARCA: <strong>{ivaCondition.replace(/_/g, " ")}</strong> · PV{" "}
                    <strong>{String(Number(pointOfSale) || 1).padStart(4, "0")}</strong>
                  </li>
                  <li>• Depósito Principal + Consumidor Final creados</li>
                  <li>
                    • 3 plantillas (Factura, Remito, Presupuesto) en{" "}
                    <strong>{defaultFormat.replace("_", " ")}</strong>
                  </li>
                  <li>
                    • {categories.length} categoría(s) listas para cargar productos
                  </li>
                  <li>
                    • Ingreso automático con usuario <strong>@{username}</strong>
                  </li>
                </ul>
              </div>
            </div>
          )}

          {/* Navegación inferior */}
          <div className="mt-6 flex flex-col-reverse gap-2.5 border-t border-zinc-200 pt-4 sm:flex-row sm:items-center sm:justify-between">
            {step > 1 ? (
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setStep((prev) => (prev - 1) as Step);
                }}
                className="inline-flex items-center justify-center gap-2 rounded-xl border-2 border-zinc-300 bg-white px-4 py-2.5 text-sm font-bold text-zinc-800 hover:bg-zinc-50"
              >
                <ArrowLeft className="h-4 w-4" />
                Anterior
              </button>
            ) : (
              <Link
                href="/login"
                className="inline-flex items-center justify-center gap-2 rounded-xl border-2 border-zinc-300 bg-white px-4 py-2.5 text-sm font-bold text-zinc-800 hover:bg-zinc-50"
              >
                Volver a Iniciar sesión
              </Link>
            )}

            {step < 3 ? (
              <button
                type="button"
                onClick={handleNext}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-zinc-900 px-6 py-2.5 text-sm font-bold text-white hover:bg-zinc-800"
              >
                Continuar
                <ArrowRight className="h-4 w-4" />
              </button>
            ) : (
              <button
                type="submit"
                disabled={submitting || processingLogo}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 px-6 py-3 text-sm font-extrabold text-white shadow hover:bg-emerald-800 disabled:opacity-50"
              >
                <CheckCircle2 className="h-4 w-4" />
                {submitting
                  ? "Creando y preconfigurando..."
                  : "Crear cuenta y entrar al sistema"}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
