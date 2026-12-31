"use client";

import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Info,
  Percent,
  Trash2,
  Upload,
} from "lucide-react";
import * as XLSX from "xlsx";
import { apiFetch, ApiError } from "@/lib/api-client";
import { formatARS } from "@/lib/formatters";
import type { Category, Supplier } from "@/types/api";

type ImportMode = "CREATE_AND_UPDATE" | "CREATE_ONLY" | "UPDATE_PRICES_ONLY";

interface ParsedRow {
  excelRow: number;
  sku?: string;
  barcode?: string;
  name: string;
  brand?: string;
  categoryName?: string;
  supplierName?: string;
  costPrice?: number;
  marginPercent?: number;
  salePrice?: number;
  ivaRate?: number;
  stock?: number;
  minStock?: number;
  error?: string;
}

interface ImportResult {
  created: number;
  updated: number;
  skipped: number;
  errors: Array<{
    row: number;
    sku?: string;
    name?: string;
    message: string;
  }>;
}

interface BulkPriceResult {
  updatedCount: number;
  percent: number;
  roundTo: number;
}

function normalizeHeader(raw: string): string {
  return raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");
}

function parseNumberCell(value: unknown): number | undefined {
  if (value === null || value === undefined || value === "") return undefined;
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : undefined;
  }
  const str = String(value)
    .trim()
    .replace(/\$/g, "")
    .replace(/%/g, "")
    .replace(/\s+/g, "");
  if (!str) return undefined;

  // Soporta formato argentino "1.250,50" y estándar "1250.50"
  const normalized =
    str.includes(",") && str.includes(".")
      ? str.lastIndexOf(",") > str.lastIndexOf(".")
        ? str.replace(/\./g, "").replace(",", ".")
        : str.replace(/,/g, "")
      : str.includes(",")
        ? str.replace(",", ".")
        : str;

  const num = Number(normalized);
  return Number.isFinite(num) ? num : undefined;
}

function parseIntCell(value: unknown): number | undefined {
  const num = parseNumberCell(value);
  if (num === undefined) return undefined;
  return Math.max(0, Math.round(num));
}

function pickCell(
  record: Record<string, unknown>,
  aliases: string[],
): unknown {
  for (const key of aliases) {
    if (record[key] !== undefined && record[key] !== null && String(record[key]).trim() !== "") {
      return record[key];
    }
  }
  return undefined;
}

export default function ImportarPage() {
  const [activeTab, setActiveTab] = useState<"EXCEL" | "PRECIOS">("EXCEL");
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Estado Importación Excel
  const [fileName, setFileName] = useState<string | null>(null);
  const [mode, setMode] = useState<ImportMode>("CREATE_AND_UPDATE");
  const [parsedRows, setParsedRows] = useState<ParsedRow[]>([]);
  const [parseError, setParseError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<ImportResult | null>(null);

  // Estado Aumento Masivo de Precios
  const [categories, setCategories] = useState<Category[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [bulkPercent, setBulkPercent] = useState("10");
  const [bulkCategoryId, setBulkCategoryId] = useState("");
  const [bulkSupplierId, setBulkSupplierId] = useState("");
  const [bulkApplyToCost, setBulkApplyToCost] = useState(true);
  const [bulkRoundTo, setBulkRoundTo] = useState<0 | 10 | 50 | 100>(10);
  const [bulkReason, setBulkReason] = useState("");
  const [bulkSaving, setBulkSaving] = useState(false);
  const [bulkError, setBulkError] = useState<string | null>(null);
  const [bulkResult, setBulkResult] = useState<BulkPriceResult | null>(null);

  useEffect(() => {
    apiFetch<Category[]>("/products/categories")
      .then((data) => setCategories(data))
      .catch(() => {});
    apiFetch<Supplier[]>("/suppliers")
      .then((data) => setSuppliers(data))
      .catch(() => {});
  }, []);

  const validRows = useMemo(
    () => parsedRows.filter((r) => !r.error),
    [parsedRows],
  );
  const invalidRows = useMemo(
    () => parsedRows.filter((r) => Boolean(r.error)),
    [parsedRows],
  );

  const handleDownloadTemplate = () => {
    const sampleData = [
      {
        nombre: "Cuaderno Tapa Dura A4 Rayado x 80 Hojas",
        precio_venta: 4800,
        costo: 3200,
        margen: 50,
        sku: "",
        codigo_barras: "7790510001011",
        marca: "Rivadavia",
        categoria: "Librería Escolar",
        proveedor: "Distribuidora Centro",
        stock: 30,
        stock_minimo: 5,
        iva: 21,
      },
      {
        nombre: "Martillo Galponero Cabo Fibra 27mm",
        precio_venta: 18500,
        costo: 12000,
        margen: 54.17,
        sku: "HER-001",
        codigo_barras: "7791234567890",
        marca: "Stanley",
        categoria: "Herramientas Manuales",
        proveedor: "Ferretera Mayorista",
        stock: 15,
        stock_minimo: 3,
        iva: 21,
      },
    ];

    const worksheet = XLSX.utils.json_to_sheet(sampleData);
    worksheet["!cols"] = [
      { wch: 42 },
      { wch: 14 },
      { wch: 12 },
      { wch: 10 },
      { wch: 12 },
      { wch: 18 },
      { wch: 16 },
      { wch: 22 },
      { wch: 22 },
      { wch: 10 },
      { wch: 14 },
      { wch: 8 },
    ];
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Productos");
    XLSX.writeFile(workbook, "plantilla-importacion-cajaclara.xlsx");
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setParseError(null);
    setImportResult(null);
    setFileName(file.name);

    try {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: "array" });
      const firstSheetName = workbook.SheetNames[0];
      if (!firstSheetName) {
        setParseError("El archivo no contiene hojas de cálculo.");
        setParsedRows([]);
        return;
      }

      const sheet = workbook.Sheets[firstSheetName];
      const rawJson = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
        defval: "",
      });

      if (rawJson.length === 0) {
        setParseError("La planilla está vacía o no tiene filas debajo de los encabezados.");
        setParsedRows([]);
        return;
      }

      if (rawJson.length > 2000) {
        setParseError(
          `El archivo tiene ${rawJson.length} filas. El máximo permitido por carga es de 2.000 productos (podés dividirlo en 2 archivos).`,
        );
        setParsedRows([]);
        return;
      }

      const mapped: ParsedRow[] = rawJson.map((rawRow, idx) => {
        const normalized: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(rawRow)) {
          normalized[normalizeHeader(k)] = v;
        }

        const nameVal = pickCell(normalized, [
          "nombre",
          "descripcion",
          "producto",
          "articulo",
          "detalle",
          "name",
          "title",
        ]);
        const skuVal = pickCell(normalized, [
          "sku",
          "codigo_interno",
          "codigo",
          "cod",
          "cod_interno",
          "id_interno",
        ]);
        const barcodeVal = pickCell(normalized, [
          "codigo_barras",
          "codigo_de_barras",
          "barras",
          "ean",
          "ean13",
          "barcode",
        ]);
        const brandVal = pickCell(normalized, ["marca", "brand", "fabricante"]);
        const categoryVal = pickCell(normalized, [
          "categoria",
          "rubro",
          "familia",
          "category",
        ]);
        const supplierVal = pickCell(normalized, [
          "proveedor",
          "distribuidor",
          "supplier",
        ]);
        const costVal = parseNumberCell(
          pickCell(normalized, [
            "costo",
            "precio_costo",
            "precio_de_costo",
            "cost",
            "costprice",
            "cost_price",
          ]),
        );
        const marginVal = parseNumberCell(
          pickCell(normalized, [
            "margen",
            "ganancia",
            "margen_porcentaje",
            "margin",
            "margin_percent",
          ]),
        );
        const saleVal = parseNumberCell(
          pickCell(normalized, [
            "precio_venta",
            "precio_de_venta",
            "precio",
            "venta",
            "pvp",
            "sale_price",
            "saleprice",
            "price",
          ]),
        );
        const ivaVal = parseNumberCell(
          pickCell(normalized, ["iva", "alicuota_iva", "iva_rate"]),
        );
        const stockVal = parseIntCell(
          pickCell(normalized, ["stock", "cantidad", "stock_inicial", "existencia"]),
        );
        const minStockVal = parseIntCell(
          pickCell(normalized, ["stock_minimo", "minimo", "min_stock", "minstock"]),
        );

        const name = nameVal ? String(nameVal).trim() : "";
        let error: string | undefined;

        if (!name) {
          error = "Falta la columna obligatoria 'nombre' (o descripción).";
        } else if (
          saleVal === undefined &&
          (costVal === undefined || marginVal === undefined)
        ) {
          error =
            "Debe tener 'precio_venta' válido (o bien 'costo' + 'margen').";
        } else if (saleVal !== undefined && saleVal < 0) {
          error = "El precio de venta no puede ser negativo.";
        } else if (costVal !== undefined && costVal < 0) {
          error = "El costo no puede ser negativo.";
        }

        const computedSale =
          saleVal !== undefined
            ? saleVal
            : costVal !== undefined && marginVal !== undefined
              ? Number((costVal * (1 + marginVal / 100)).toFixed(2))
              : undefined;

        return {
          excelRow: idx + 2,
          sku: skuVal ? String(skuVal).trim().toUpperCase() : undefined,
          barcode: barcodeVal ? String(barcodeVal).trim() : undefined,
          name,
          brand: brandVal ? String(brandVal).trim() : undefined,
          categoryName: categoryVal ? String(categoryVal).trim() : undefined,
          supplierName: supplierVal ? String(supplierVal).trim() : undefined,
          costPrice: costVal,
          marginPercent: marginVal,
          salePrice: computedSale,
          ivaRate: ivaVal,
          stock: stockVal,
          minStock: minStockVal,
          error,
        };
      });

      setParsedRows(mapped);
    } catch {
      setParseError(
        "No se pudo leer el archivo. Verificá que sea un Excel (.xlsx / .xls) o CSV válido.",
      );
      setParsedRows([]);
    } finally {
      e.target.value = "";
    }
  };

  const handleConfirmImport = async () => {
    if (validRows.length === 0) return;
    setImporting(true);
    setParseError(null);
    setImportResult(null);

    try {
      const payload = {
        mode,
        items: validRows.map((r) => ({
          sku: r.sku || undefined,
          barcode: r.barcode || undefined,
          name: r.name,
          brand: r.brand || undefined,
          categoryName: r.categoryName || undefined,
          supplierName: r.supplierName || undefined,
          costPrice: r.costPrice,
          marginPercent: r.marginPercent,
          salePrice: r.salePrice,
          ivaRate: r.ivaRate,
          stock: r.stock,
          minStock: r.minStock,
        })),
      };

      const res = await apiFetch<ImportResult>("/products/import", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      setImportResult(res);
    } catch (err) {
      setParseError(
        err instanceof ApiError
          ? err.message
          : "Error al importar los productos.",
      );
    } finally {
      setImporting(false);
    }
  };

  const handleClearFile = () => {
    setFileName(null);
    setParsedRows([]);
    setParseError(null);
    setImportResult(null);
  };

  const handleBulkPriceSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const pct = Number(bulkPercent);
    if (!Number.isFinite(pct) || pct === 0) {
      setBulkError("Ingresá un porcentaje válido distinto de 0 (ej: 15 o -10).");
      return;
    }

    setBulkSaving(true);
    setBulkError(null);
    setBulkResult(null);

    try {
      const res = await apiFetch<BulkPriceResult>("/products/bulk-price-update", {
        method: "POST",
        body: JSON.stringify({
          percent: pct,
          categoryId: bulkCategoryId || undefined,
          supplierId: bulkSupplierId || undefined,
          applyToCost: bulkApplyToCost,
          roundTo: bulkRoundTo,
          reason: bulkReason.trim() || undefined,
        }),
      });
      setBulkResult(res);
    } catch (err) {
      setBulkError(
        err instanceof ApiError
          ? err.message
          : "No se pudo aplicar la actualización masiva de precios.",
      );
    } finally {
      setBulkSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      {/* Selector de pestañas */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 border-red-600 bg-white p-3.5 sm:p-4">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setActiveTab("EXCEL")}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold transition ${
              activeTab === "EXCEL"
                ? "bg-zinc-900 text-white"
                : "border border-zinc-300 bg-zinc-50 text-zinc-800 hover:bg-zinc-100"
            }`}
          >
            <FileSpreadsheet className="h-4 w-4" />
            1. Importar desde Excel / CSV
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("PRECIOS")}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold transition ${
              activeTab === "PRECIOS"
                ? "bg-zinc-900 text-white"
                : "border border-zinc-300 bg-zinc-50 text-zinc-800 hover:bg-zinc-100"
            }`}
          >
            <Percent className="h-4 w-4" />
            2. Aumento masivo de precios (%)
          </button>
        </div>

        <Link
          href="/productos"
          className="rounded-xl border border-zinc-300 px-3.5 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
        >
          Ver catálogo en Productos y Stock →
        </Link>
      </div>

      {activeTab === "EXCEL" ? (
        <div className="space-y-5">
          {/* Guía de condiciones del archivo Excel */}
          <div className="rounded-xl border-2 border-red-600 bg-white p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <Info className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
                <div>
                  <h2 className="text-base font-bold text-zinc-900">
                    Condiciones que debe cumplir el archivo Excel / CSV
                  </h2>
                  <p className="mt-0.5 text-xs text-zinc-600">
                    Podés usar tu propia planilla o descargar nuestra plantilla ya
                    armada para evitar errores.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleDownloadTemplate}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-800"
              >
                <Download className="h-4 w-4" />
                Descargar plantilla Excel (.xlsx)
              </button>
            </div>

            <div className="mt-4 grid gap-4 md:grid-cols-2">
              <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-4 text-xs text-zinc-800">
                <p className="mb-2 font-bold uppercase tracking-wide text-zinc-900">
                  Reglas obligatorias del archivo
                </p>
                <ul className="list-disc space-y-1.5 pl-4">
                  <li>
                    <strong>Formato:</strong> Excel (<code>.xlsx</code>,{" "}
                    <code>.xls</code>) o <code>.csv</code>. Se lee la{" "}
                    <strong>primera hoja</strong> del archivo.
                  </li>
                  <li>
                    <strong>Fila 1:</strong> debe tener los nombres de las
                    columnas (sin filas vacías ni títulos decorativos arriba).
                  </li>
                  <li>
                    <strong>Columnas obligatorias:</strong>{" "}
                    <code>nombre</code> (o <code>descripcion</code>) y{" "}
                    <code>precio_venta</code> (o bien <code>costo</code> +{" "}
                    <code>margen</code> para que calcule el precio solo).
                  </li>
                  <li>
                    <strong>Límite por carga:</strong> hasta{" "}
                    <strong>2.000 productos</strong> por archivo.
                  </li>
                  <li>
                    <strong>Números:</strong> acepta formato argentino (
                    <code>1.500,50</code>) o punto decimal (<code>1500.50</code>
                    ), con o sin signo <code>$</code>.
                  </li>
                </ul>
              </div>

              <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-4 text-xs text-zinc-800">
                <p className="mb-2 font-bold uppercase tracking-wide text-zinc-900">
                  Columnas opcionales y comportamiento inteligente
                </p>
                <ul className="list-disc space-y-1.5 pl-4">
                  <li>
                    <strong>
                      <code>sku</code> (código interno):
                    </strong>{" "}
                    si lo dejás vacío, CajaClara genera el código{" "}
                    <strong>autoincremental automático</strong> (<code>0001</code>,{" "}
                    <code>0002</code>…).
                  </li>
                  <li>
                    <strong>
                      <code>codigo_barras</code>, <code>marca</code>,{" "}
                      <code>costo</code>, <code>margen</code>,{" "}
                      <code>stock</code>, <code>stock_minimo</code>,{" "}
                      <code>iva</code>:
                    </strong>{" "}
                    opcionales (IVA por defecto <code>21%</code>, stock{" "}
                    <code>0</code>).
                  </li>
                  <li>
                    <strong>
                      <code>categoria</code> y <code>proveedor</code>:
                    </strong>{" "}
                    si no existen en tu comercio, se crean automáticamente al
                    importar.
                  </li>
                  <li>
                    <strong>Productos existentes:</strong> se detectan por{" "}
                    <code>sku</code> o <code>codigo_barras</code> y se
                    actualizan (o se omiten) según el modo que elijas abajo.
                  </li>
                </ul>
              </div>
            </div>
          </div>

          {/* Zona de carga y opciones */}
          <div className="space-y-4 rounded-xl border-2 border-red-600 bg-white p-4 sm:p-5">
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-bold uppercase text-zinc-700">
                  Modo de importación
                </label>
                <select
                  value={mode}
                  onChange={(e) => setMode(e.target.value as ImportMode)}
                  className="w-full rounded-xl border-2 border-zinc-300 bg-white px-3 py-2.5 text-sm font-medium text-zinc-900"
                >
                  <option value="CREATE_AND_UPDATE">
                    Crear productos nuevos y actualizar existentes (Recomendado)
                  </option>
                  <option value="CREATE_ONLY">
                    Solo crear productos nuevos (omitir códigos ya existentes)
                  </option>
                  <option value="UPDATE_PRICES_ONLY">
                    Solo actualizar precios de productos existentes (no crea nuevos)
                  </option>
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold uppercase text-zinc-700">
                  Seleccionar archivo Excel / CSV
                </label>
                <div className="flex items-center gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border-2 border-dashed border-zinc-400 bg-zinc-50 px-4 py-2.5 text-sm font-bold text-zinc-800 hover:border-zinc-900 hover:bg-zinc-100"
                  >
                    <Upload className="h-4 w-4" />
                    {fileName ? `Archivo: ${fileName}` : "Elegir archivo .xlsx, .xls o .csv"}
                  </button>
                  {fileName && (
                    <button
                      type="button"
                      onClick={handleClearFile}
                      title="Quitar archivo"
                      className="rounded-xl border border-zinc-300 p-2.5 text-zinc-600 hover:bg-red-50 hover:text-red-700"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            </div>

            {parseError && (
              <div className="flex items-start gap-2 rounded-xl border-2 border-red-300 bg-red-50 px-4 py-3 text-xs font-semibold text-red-800">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{parseError}</span>
              </div>
            )}

            {importResult && (
              <div className="space-y-3 rounded-xl border-2 border-emerald-500 bg-emerald-50 p-4">
                <div className="flex items-center gap-2 text-sm font-bold text-emerald-900">
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-700" />
                  Importación finalizada correctamente
                </div>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-lg bg-white p-3 text-center">
                    <p className="text-xs font-semibold text-zinc-500">Creados</p>
                    <p className="text-2xl font-extrabold text-emerald-700">
                      {importResult.created}
                    </p>
                  </div>
                  <div className="rounded-lg bg-white p-3 text-center">
                    <p className="text-xs font-semibold text-zinc-500">Actualizados</p>
                    <p className="text-2xl font-extrabold text-blue-700">
                      {importResult.updated}
                    </p>
                  </div>
                  <div className="rounded-lg bg-white p-3 text-center">
                    <p className="text-xs font-semibold text-zinc-500">Omitidos</p>
                    <p className="text-2xl font-extrabold text-zinc-700">
                      {importResult.skipped}
                    </p>
                  </div>
                  <div className="rounded-lg bg-white p-3 text-center">
                    <p className="text-xs font-semibold text-zinc-500">Errores</p>
                    <p className="text-2xl font-extrabold text-red-700">
                      {importResult.errors.length}
                    </p>
                  </div>
                </div>
                {importResult.errors.length > 0 && (
                  <div className="max-h-40 overflow-y-auto rounded-lg border border-red-200 bg-white p-3 text-xs text-red-800">
                    <p className="mb-1 font-bold">Detalle de filas con error:</p>
                    {importResult.errors.map((e, i) => (
                      <p key={i}>
                        Fila {e.row} {e.name ? `(${e.name})` : ""}: {e.message}
                      </p>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Vista previa antes de importar */}
            {parsedRows.length > 0 && (
              <div className="space-y-3 border-t border-zinc-200 pt-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                    <span className="rounded-full bg-zinc-100 px-3 py-1 text-zinc-800">
                      Total leídas: {parsedRows.length}
                    </span>
                    <span className="rounded-full bg-emerald-100 px-3 py-1 text-emerald-800">
                      Válidas: {validRows.length}
                    </span>
                    {invalidRows.length > 0 && (
                      <span className="rounded-full bg-red-100 px-3 py-1 text-red-800">
                        Con error (se omitirán): {invalidRows.length}
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={importing || validRows.length === 0}
                    onClick={() => void handleConfirmImport()}
                    className="inline-flex items-center gap-2 rounded-xl bg-zinc-900 px-5 py-2.5 text-sm font-bold text-white hover:bg-zinc-800 disabled:opacity-40"
                  >
                    <Upload className="h-4 w-4" />
                    {importing
                      ? "Importando productos..."
                      : `Confirmar e importar ${validRows.length} producto(s)`}
                  </button>
                </div>

                {invalidRows.length > 0 && (
                  <div className="max-h-36 overflow-y-auto rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950">
                    <p className="mb-1 font-bold">
                      Filas con errores detectados en la planilla:
                    </p>
                    {invalidRows.slice(0, 15).map((r) => (
                      <p key={r.excelRow}>
                        • Fila {r.excelRow}
                        {r.name ? ` (${r.name})` : ""}: {r.error}
                      </p>
                    ))}
                    {invalidRows.length > 15 && (
                      <p className="mt-1 italic">
                        …y {invalidRows.length - 15} fila(s) más con error.
                      </p>
                    )}
                  </div>
                )}

                <div className="overflow-x-auto rounded-xl border border-zinc-200">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-zinc-200 bg-zinc-50 uppercase text-zinc-600">
                      <tr>
                        <th className="px-3 py-2">Fila</th>
                        <th className="px-3 py-2">SKU</th>
                        <th className="px-3 py-2">Producto</th>
                        <th className="px-3 py-2">Categoría</th>
                        <th className="px-3 py-2">Proveedor</th>
                        <th className="px-3 py-2 text-right">Costo</th>
                        <th className="px-3 py-2 text-right">Venta</th>
                        <th className="px-3 py-2 text-right">Stock</th>
                        <th className="px-3 py-2">Estado</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100">
                      {parsedRows.slice(0, 25).map((r) => (
                        <tr
                          key={r.excelRow}
                          className={r.error ? "bg-red-50/70" : "hover:bg-zinc-50"}
                        >
                          <td className="px-3 py-2 font-mono text-zinc-500">
                            {r.excelRow}
                          </td>
                          <td className="px-3 py-2 font-mono font-semibold text-zinc-700">
                            {r.sku || <span className="italic text-zinc-400">Auto</span>}
                          </td>
                          <td className="px-3 py-2 font-medium text-zinc-900">
                            {r.name || "—"}
                            {r.brand ? (
                              <span className="ml-1 text-zinc-500">({r.brand})</span>
                            ) : null}
                          </td>
                          <td className="px-3 py-2 text-zinc-600">
                            {r.categoryName || "—"}
                          </td>
                          <td className="px-3 py-2 text-zinc-600">
                            {r.supplierName || "—"}
                          </td>
                          <td className="px-3 py-2 text-right">
                            {r.costPrice !== undefined ? formatARS(r.costPrice) : "—"}
                          </td>
                          <td className="px-3 py-2 text-right font-bold text-zinc-900">
                            {r.salePrice !== undefined ? formatARS(r.salePrice) : "—"}
                          </td>
                          <td className="px-3 py-2 text-right">
                            {r.stock !== undefined ? r.stock : "—"}
                          </td>
                          <td className="px-3 py-2">
                            {r.error ? (
                              <span className="font-semibold text-red-700">
                                {r.error}
                              </span>
                            ) : (
                              <span className="rounded-full bg-emerald-100 px-2 py-0.5 font-semibold text-emerald-800">
                                Lista
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {parsedRows.length > 25 && (
                    <p className="border-t border-zinc-200 bg-zinc-50 px-3 py-2 text-center text-xs text-zinc-500">
                      Mostrando las primeras 25 filas de {parsedRows.length}.
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
        /* Pestaña 2: Aumento / Actualización Masiva de Precios (%) */
        <form
          onSubmit={handleBulkPriceSubmit}
          className="space-y-4 rounded-xl border-2 border-red-600 bg-white p-4 sm:p-5"
        >
          <div>
            <h2 className="text-base font-bold text-zinc-900">
              Actualización masiva de precios por porcentaje
            </h2>
            <p className="mt-0.5 text-xs text-zinc-600">
              Aplicá un aumento o descuento porcentual a todo tu catálogo, a una
              categoría específica o a un distribuidor. Cada cambio queda
              registrado en el historial de precios.
            </p>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-bold uppercase text-zinc-700">
                Porcentaje (%) *
              </label>
              <input
                type="number"
                step="0.5"
                min="-90"
                max="500"
                required
                value={bulkPercent}
                onChange={(e) => setBulkPercent(e.target.value)}
                placeholder="Ej: 15 (aumento) o -10 (baja)"
                className="w-full rounded-xl border-2 border-zinc-300 px-3 py-2.5 text-base font-bold text-zinc-900"
              />
              <p className="mt-1 text-[11px] text-zinc-500">
                Usá positivo para subir (ej. <code>15</code>) o negativo para
                bajar (ej. <code>-10</code>).
              </p>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold uppercase text-zinc-700">
                Filtrar por categoría
              </label>
              <select
                value={bulkCategoryId}
                onChange={(e) => setBulkCategoryId(e.target.value)}
                className="w-full rounded-xl border-2 border-zinc-300 bg-white px-3 py-2.5 text-sm"
              >
                <option value="">Todas las categorías</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold uppercase text-zinc-700">
                Filtrar por distribuidor / proveedor
              </label>
              <select
                value={bulkSupplierId}
                onChange={(e) => setBulkSupplierId(e.target.value)}
                className="w-full rounded-xl border-2 border-zinc-300 bg-white px-3 py-2.5 text-sm"
              >
                <option value="">Todos los proveedores</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold uppercase text-zinc-700">
                Redondeo del precio de venta
              </label>
              <select
                value={bulkRoundTo}
                onChange={(e) =>
                  setBulkRoundTo(Number(e.target.value) as 0 | 10 | 50 | 100)
                }
                className="w-full rounded-xl border-2 border-zinc-300 bg-white px-3 py-2.5 text-sm"
              >
                <option value={0}>Sin redondeo especial (centavos exactos)</option>
                <option value={10}>Redondear a múltiplos de $10</option>
                <option value={50}>Redondear a múltiplos de $50</option>
                <option value={100}>Redondear a múltiplos de $100</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold uppercase text-zinc-700">
                Motivo (opcional)
              </label>
              <input
                value={bulkReason}
                onChange={(e) => setBulkReason(e.target.value)}
                placeholder="Ej: Lista nueva proveedor enero"
                className="w-full rounded-xl border-2 border-zinc-300 px-3 py-2.5 text-sm"
              />
            </div>
          </div>

          <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-zinc-200 bg-zinc-50 px-4 py-3 text-sm font-medium text-zinc-800">
            <input
              type="checkbox"
              checked={bulkApplyToCost}
              onChange={(e) => setBulkApplyToCost(e.target.checked)}
              className="h-4 w-4 accent-zinc-900"
            />
            Aplicar el mismo porcentaje también al precio de costo (mantiene tu margen)
          </label>

          {bulkError && (
            <div className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-xs font-semibold text-red-800">
              {bulkError}
            </div>
          )}

          {bulkResult && (
            <div className="flex items-center gap-2 rounded-xl border-2 border-emerald-500 bg-emerald-50 px-4 py-3 text-sm font-bold text-emerald-900">
              <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-700" />
              Se actualizaron {bulkResult.updatedCount} producto(s) con{" "}
              {bulkResult.percent > 0 ? `+${bulkResult.percent}%` : `${bulkResult.percent}%`}
              {bulkResult.roundTo > 0
                ? ` (redondeado a $${bulkResult.roundTo})`
                : ""}
              .
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={bulkSaving}
              className="inline-flex items-center gap-2 rounded-xl bg-zinc-900 px-5 py-3 text-sm font-bold text-white hover:bg-zinc-800 disabled:opacity-40"
            >
              <Percent className="h-4 w-4" />
              {bulkSaving ? "Aplicando actualización..." : "Aplicar aumento masivo"}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
