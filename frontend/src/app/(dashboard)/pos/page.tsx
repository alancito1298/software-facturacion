"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Barcode,
  CheckCircle2,
  CreditCard,
  Loader2,
  Minus,
  Plus,
  Printer,
  Receipt,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  ShoppingCart,
  Trash2,
  TrendingUp,
  Wallet,
  X,
} from "lucide-react";
import { DocumentPrintModal } from "@/components/pos/DocumentPrintModal";
import { useBarcodeScanner } from "@/hooks/useBarcodeScanner";
import { apiFetch, ApiError } from "@/lib/api-client";
import { formatARS, formatCuit } from "@/lib/formatters";
import { filterProductsLocally } from "@/lib/product-search";
import type {
  Category,
  Customer,
  DailyReportDetailResponse,
  DailyReportRecord,
  DocumentRecord,
  PaginatedResponse,
  PaymentMethod,
  Product,
  Supplier,
} from "@/types/api";

interface CartLine {
  product: Product;
  quantity: number;
  unitPrice: number;
}

interface PaymentLine {
  id: string;
  method: PaymentMethod;
  amount: string;
  reference: string;
}

type SaleMode = "FACTURA_ARCA" | "REMITO" | "PRESUPUESTO";

interface ArcaStatusInfo {
  environment: "MOCK" | "HOMOLOGACION" | "PRODUCCION";
  connected: boolean;
  message: string;
  pointOfSale: number;
  hasCertificate: boolean;
  certExpiresAt: string | null;
}

export default function PosPage() {
  const searchRef = useRef<HTMLInputElement>(null);
  const searchContainerRef = useRef<HTMLDivElement>(null);
  const resultItemRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const [searchText, setSearchText] = useState("");
  const [catalogProducts, setCatalogProducts] = useState<Product[]>([]);
  const [catalogComplete, setCatalogComplete] = useState(false);
  const [categories, setCategories] = useState<Category[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState("");
  const [selectedSupplierId, setSelectedSupplierId] = useState("");
  const [searchResults, setSearchResults] = useState<Product[]>([]);
  const [searchTotal, setSearchTotal] = useState(0);
  const [searching, setSearching] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>("");
  const [documentMode, setDocumentMode] = useState<SaleMode>("FACTURA_ARCA");
  const [singleMethod, setSingleMethod] = useState<PaymentMethod>("EFECTIVO");
  const [singleRef, setSingleRef] = useState("");
  const [splitPayments, setSplitPayments] = useState<PaymentLine[] | null>(
    null,
  );
  const [notes, setNotes] = useState("");
  const [adjustmentKind, setAdjustmentKind] = useState<"DISCOUNT" | "SURCHARGE">("DISCOUNT");
  const [adjustmentMode, setAdjustmentMode] = useState<"PERCENT" | "FIXED">("PERCENT");
  const [adjustmentValue, setAdjustmentValue] = useState("");

  const [cart, setCart] = useState<CartLine[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [arcaStatus, setArcaStatus] = useState<ArcaStatusInfo | null>(null);
  const [checkingArca, setCheckingArca] = useState(true);
  const [todayMetrics, setTodayMetrics] = useState<DailyReportRecord | null>(
    null,
  );
  const [feedback, setFeedback] = useState<{
    type: "error" | "info";
    text: string;
  } | null>(null);
  const [emittedDoc, setEmittedDoc] = useState<DocumentRecord | null>(null);
  const [autoPrint, setAutoPrint] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return window.localStorage.getItem("cajaclara_pos_auto_print") === "1";
  });

  const toggleAutoPrint = (next: boolean) => {
    setAutoPrint(next);
    if (typeof window !== "undefined") {
      window.localStorage.setItem("cajaclara_pos_auto_print", next ? "1" : "0");
    }
  };

  const reloadTodayMetrics = useCallback(async () => {
    try {
      const res = await apiFetch<DailyReportDetailResponse>(
        "/daily-reports/by-date/today",
      );
      setTodayMetrics(res.report);
    } catch {
      // mantiene las métricas anteriores si falla
    }
  }, []);

  const checkArcaStatus = useCallback(async () => {
    setCheckingArca(true);
    try {
      const status = await apiFetch<ArcaStatusInfo>("/arca/status");
      setArcaStatus(status);
    } catch {
      setArcaStatus({
        environment: "HOMOLOGACION",
        connected: false,
        message: "No se pudo consultar el estado de conexión con ARCA.",
        pointOfSale: 1,
        hasCertificate: false,
        certExpiresAt: null,
      });
    } finally {
      setCheckingArca(false);
    }
  }, []);

  const reloadCatalog = useCallback(async () => {
    try {
      const res = await apiFetch<PaginatedResponse<Product>>(
        "/products?limit=500",
      );
      setCatalogProducts(res.data);
      setCatalogComplete(res.meta.total <= res.data.length);
    } catch {
      setCatalogComplete(false);
    }
  }, []);

  useEffect(() => {
    void reloadCatalog();
    void checkArcaStatus();
    void reloadTodayMetrics();

    apiFetch<PaginatedResponse<Customer>>("/customers?limit=100")
      .then((res) => {
        setCustomers(res.data);
      })
      .catch(() => {});

    apiFetch<Category[]>("/products/categories")
      .then((data) => setCategories(data))
      .catch(() => {});

    apiFetch<Supplier[]>("/suppliers")
      .then((data) => setSuppliers(data))
      .catch(() => {});
  }, [reloadCatalog]);

  const hasActiveSearchOrFilter = Boolean(
    searchText.trim() || selectedCategoryId || selectedSupplierId,
  );

  useEffect(() => {
    const q = searchText.trim();
    if (!q && !selectedCategoryId && !selectedSupplierId) {
      setSearchResults([]);
      setSearchTotal(0);
      setSearching(false);
      setHasSearched(false);
      setHighlightedIndex(0);
      return;
    }

    if (catalogComplete) {
      const matches = filterProductsLocally(catalogProducts, {
        query: q,
        categoryId: selectedCategoryId,
        supplierId: selectedSupplierId,
      });
      setSearchResults(matches.slice(0, 20));
      setSearchTotal(matches.length);
      setHighlightedIndex(0);
      setHasSearched(true);
      setSearching(false);
      return;
    }

    let active = true;
    setSearching(true);
    setDropdownOpen(true);

    const params = new URLSearchParams({ limit: "15" });
    if (q) params.set("q", q);
    if (selectedCategoryId) params.set("categoryId", selectedCategoryId);
    if (selectedSupplierId) params.set("supplierId", selectedSupplierId);

    const timer = setTimeout(() => {
      apiFetch<PaginatedResponse<Product>>(`/products?${params.toString()}`)
        .then((res) => {
          if (!active) return;
          setSearchResults(res.data);
          setSearchTotal(res.meta.total);
          setHighlightedIndex(0);
          setHasSearched(true);
        })
        .catch(() => {
          if (!active) return;
          setSearchResults([]);
          setSearchTotal(0);
          setHasSearched(true);
        })
        .finally(() => {
          if (active) setSearching(false);
        });
    }, 100);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [
    searchText,
    selectedCategoryId,
    selectedSupplierId,
    catalogComplete,
    catalogProducts,
  ]);

  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(e.target as Node)
      ) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, []);

  useEffect(() => {
    resultItemRefs.current[highlightedIndex]?.scrollIntoView({
      block: "nearest",
    });
  }, [highlightedIndex]);

  const visibleSearchResults =
    dropdownOpen && hasActiveSearchOrFilter ? searchResults : [];

  const highlightTokens = useMemo(
    () =>
      searchText
        .trim()
        .split(/\s+/)
        .filter((t) => t.length > 0),
    [searchText],
  );

  const renderHighlighted = useCallback(
    (text: string) => {
      if (highlightTokens.length === 0) return text;
      const escaped = highlightTokens.map((t) =>
        t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
      );
      const regex = new RegExp(`(${escaped.join("|")})`, "gi");
      const parts = text.split(regex);
      return parts.map((part, idx) =>
        idx % 2 === 1 ? (
          <mark
            key={idx}
            className="rounded bg-amber-100 px-0.5 text-zinc-950"
          >
            {part}
          </mark>
        ) : (
          part
        ),
      );
    },
    [highlightTokens],
  );

  const affectsStock = documentMode !== "PRESUPUESTO";

  const cartQtyByProductId = useMemo(() => {
    const map = new Map<string, number>();
    for (const line of cart) {
      map.set(line.product.id, line.quantity);
    }
    return map;
  }, [cart]);

  const addProductToCart = useCallback(
    (product: Product) => {
      const currentInCart = cartQtyByProductId.get(product.id) ?? 0;
      const nextQty = currentInCart + 1;

      if (affectsStock && nextQty > product.currentStock) {
        setFeedback({
          type: "error",
          text: `Stock insuficiente para "${product.name}". Disponible: ${Math.max(0, product.currentStock - currentInCart)} u.`,
        });
        return;
      }

      setCart((prev) => {
        const idx = prev.findIndex((line) => line.product.id === product.id);
        if (idx >= 0) {
          return prev.map((line, i) =>
            i === idx ? { ...line, quantity: line.quantity + 1 } : line,
          );
        }
        return [
          ...prev,
          { product, quantity: 1, unitPrice: Number(product.salePrice) },
        ];
      });
      setSearchText("");
      setSearchResults([]);
      setSearchTotal(0);
      setHasSearched(false);
      setDropdownOpen(false);
      setHighlightedIndex(0);
      setFeedback(null);
      searchRef.current?.focus();
    },
    [affectsStock, cartQtyByProductId],
  );

  const lookupAndAddByCode = useCallback(
    async (code: string) => {
      const normalized = code.trim().toLowerCase();
      const cached = catalogProducts.find(
        (p) =>
          p.barcode?.toLowerCase() === normalized ||
          p.sku.toLowerCase() === normalized,
      );
      if (cached) {
        addProductToCart(cached);
        setFeedback({
          type: "info",
          text: `Agregado: ${cached.name}`,
        });
        return;
      }

      try {
        const product = await apiFetch<Product>(
          `/products/by-code/${encodeURIComponent(code.trim())}`,
        );
        addProductToCart(product);
        setFeedback({
          type: "info",
          text: `Agregado: ${product.name}`,
        });
      } catch {
        setFeedback({
          type: "error",
          text: `No se encontró ningún producto con el código "${code}".`,
        });
      }
    },
    [addProductToCart, catalogProducts],
  );

  useBarcodeScanner(lookupAndAddByCode, !emittedDoc);

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.id === selectedCustomerId) ?? null,
    [customers, selectedCustomerId],
  );

  const cartSubtotal = useMemo(
    () =>
      Number(
        cart
          .reduce((sum, line) => sum + line.quantity * line.unitPrice, 0)
          .toFixed(2),
      ),
    [cart],
  );

  const adjustedItems = useMemo(() => {
    const rawVal = Number(adjustmentValue);
    if (!Number.isFinite(rawVal) || rawVal <= 0 || cartSubtotal <= 0) {
      return cart.map((line) => ({
        ...line,
        adjustedUnitPrice: line.unitPrice,
      }));
    }

    const delta =
      adjustmentMode === "PERCENT"
        ? cartSubtotal *
          ((adjustmentKind === "DISCOUNT" ? Math.min(100, rawVal) : rawVal) /
            100)
        : adjustmentKind === "DISCOUNT"
          ? Math.min(cartSubtotal, rawVal)
          : rawVal;

    const targetTotal = Math.max(
      0,
      cartSubtotal + (adjustmentKind === "DISCOUNT" ? -delta : delta),
    );
    const factor = cartSubtotal > 0 ? targetTotal / cartSubtotal : 1;

    return cart.map((line) => ({
      ...line,
      adjustedUnitPrice: Math.max(
        0,
        Number((line.unitPrice * factor).toFixed(2)),
      ),
    }));
  }, [cart, cartSubtotal, adjustmentKind, adjustmentMode, adjustmentValue]);

  const cartTotal = useMemo(
    () =>
      Number(
        adjustedItems
          .reduce((sum, line) => sum + line.quantity * line.adjustedUnitPrice, 0)
          .toFixed(2),
      ),
    [adjustedItems],
  );

  const adjustmentAmount = useMemo(
    () => Number((cartTotal - cartSubtotal).toFixed(2)),
    [cartTotal, cartSubtotal],
  );

  const splitSum = useMemo(() => {
    if (!splitPayments) return cartTotal;
    return splitPayments.reduce((s, p) => s + (Number(p.amount) || 0), 0);
  }, [splitPayments, cartTotal]);

  const splitRemaining = Number((cartTotal - splitSum).toFixed(2));

  const enableSplitPayments = () => {
    const half = Number((cartTotal / 2).toFixed(2));
    const rest = Number((cartTotal - half).toFixed(2));
    setSplitPayments([
      {
        id: "p-1",
        method: singleMethod,
        amount: cartTotal > 0 ? String(half) : "",
        reference: singleRef,
      },
      {
        id: "p-2",
        method: singleMethod === "EFECTIVO" ? "TRANSFERENCIA" : "EFECTIVO",
        amount: cartTotal > 0 ? String(rest) : "",
        reference: "",
      },
    ]);
  };

  const arcaBlocked =
    documentMode === "FACTURA_ARCA" &&
    !checkingArca &&
    arcaStatus !== null &&
    arcaStatus.environment !== "MOCK" &&
    (!arcaStatus.connected || !arcaStatus.hasCertificate);

  const handleEmitSale = useCallback(async () => {
    if (cart.length === 0) {
      setFeedback({
        type: "error",
        text: "Agregá al menos un producto al carrito.",
      });
      return;
    }

    if (documentMode === "FACTURA_ARCA" && !selectedCustomerId) {
      setFeedback({
        type: "error",
        text: "Debés seleccionar un cliente o Consumidor Final antes de facturar.",
      });
      return;
    }

    if (arcaBlocked) {
      setFeedback({
        type: "error",
        text: "Emisión bloqueada: ARCA no está conectado o falta el certificado digital. Verificá la conexión antes de facturar para evitar emitir solo en el software.",
      });
      return;
    }

    const paymentsPayload =
      documentMode === "PRESUPUESTO"
        ? []
        : splitPayments
          ? splitPayments
              .filter((p) => Number(p.amount) > 0)
              .map((p) => ({
                method: p.method,
                amount: Number(Number(p.amount).toFixed(2)),
                reference: p.reference.trim() || undefined,
              }))
          : [
              {
                method: singleMethod,
                amount: Number(cartTotal.toFixed(2)),
                reference: singleRef.trim() || undefined,
              },
            ];

    if (
      documentMode !== "PRESUPUESTO" &&
      paymentsPayload.some((p) => p.method === "CUENTA_CORRIENTE") &&
      selectedCustomer?.isGenericFinal
    ) {
      setFeedback({
        type: "error",
        text: "Para cobrar en Cuenta Corriente debés seleccionar un cliente nominado.",
      });
      return;
    }

    if (
      documentMode !== "PRESUPUESTO" &&
      splitPayments &&
      Math.abs(splitRemaining) > 0.05
    ) {
      setFeedback({
        type: "error",
        text: `Los pagos combinados no coinciden con el total (diferencia: ${formatARS(splitRemaining)}).`,
      });
      return;
    }

    setSubmitting(true);
    setFeedback(null);

    try {
      const idempotencyKey = `pos-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const adjustmentNote =
        adjustmentAmount !== 0
          ? `${adjustmentAmount < 0 ? "Descuento" : "Recargo"}${
              adjustmentMode === "PERCENT"
                ? ` (${adjustmentAmount < 0 ? "-" : "+"}${Number(adjustmentValue)}%)`
                : ""
            }: ${adjustmentAmount < 0 ? "-" : "+"}${formatARS(Math.abs(adjustmentAmount))}`
          : "";
      const combinedNotes = [notes.trim(), adjustmentNote]
        .filter(Boolean)
        .join(" · ");

      const doc = await apiFetch<DocumentRecord>("/sales", {
        method: "POST",
        body: JSON.stringify({
          idempotencyKey,
          documentMode,
          customerId: selectedCustomerId || undefined,
          items: adjustedItems.map((line) => ({
            productId: line.product.id,
            quantity: line.quantity,
            unitPrice: line.adjustedUnitPrice,
          })),
          payments: paymentsPayload,
          notes: combinedNotes || undefined,
        }),
      });

      setEmittedDoc(doc);
      setCart([]);
      setSingleRef("");
      setSplitPayments(null);
      setNotes("");
      setAdjustmentValue("");
      void reloadCatalog();
      void reloadTodayMetrics();

      if (documentMode === "FACTURA_ARCA" && !doc.arcaAuth?.cae) {
        setFeedback({
          type: "error",
          text: `¡ATENCIÓN! Esta factura NO impactó en ARCA (sin CAE). ${
            doc.arcaAuth?.lastError
              ? `Motivo: ${doc.arcaAuth.lastError}`
              : "Reintentá desde el modal o en Comprobantes."
          }`,
        });
      }
    } catch (err) {
      setFeedback({
        type: "error",
        text:
          err instanceof ApiError
            ? err.message
            : "Error al emitir el comprobante.",
      });
    } finally {
      setSubmitting(false);
    }
  }, [
    adjustedItems,
    adjustmentAmount,
    adjustmentMode,
    adjustmentValue,
    arcaBlocked,
    cart,
    cartTotal,
    documentMode,
    notes,
    reloadCatalog,
    reloadTodayMetrics,
    selectedCustomer,
    selectedCustomerId,
    singleMethod,
    singleRef,
    splitPayments,
    splitRemaining,
  ]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F2") {
        e.preventDefault();
        searchRef.current?.focus();
        searchRef.current?.select();
      } else if (e.key === "F8" && !submitting && cart.length > 0) {
        e.preventDefault();
        void handleEmitSale();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [cart.length, handleEmitSale, submitting]);

  const handleSearchEnter = async () => {
    const q = searchText.trim();
    if (!q) return;

    const normalizedQ = q.toLowerCase();
    const exactMatch = visibleSearchResults.find(
      (p) =>
        p.barcode?.toLowerCase() === normalizedQ ||
        p.sku.toLowerCase() === normalizedQ,
    );
    if (exactMatch) {
      addProductToCart(exactMatch);
      return;
    }

    if (visibleSearchResults.length > 0) {
      const target =
        visibleSearchResults[highlightedIndex] ?? visibleSearchResults[0];
      if (target) {
        addProductToCart(target);
        return;
      }
    }

    await lookupAndAddByCode(q);
  };

  const todaySalesTotal = Number(todayMetrics?.netSalesTotal ?? 0);
  const todaySalesCount = todayMetrics?.salesCount ?? 0;
  const avgTicket =
    todaySalesCount > 0 ? todaySalesTotal / todaySalesCount : 0;
  const todayDigitalTotal =
    Number(todayMetrics?.transferSalesTotal ?? 0) +
    Number(todayMetrics?.debitSalesTotal ?? 0) +
    Number(todayMetrics?.creditSalesTotal ?? 0);
  const cartUnitsCount = useMemo(
    () => cart.reduce((sum, line) => sum + line.quantity, 0),
    [cart],
  );

  return (
    <div className="mx-auto max-w-7xl space-y-4 sm:space-y-5">
      {/* Métricas en vivo del Punto de Venta */}
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-zinc-200 bg-white p-3 sm:p-4">
          <div className="flex items-center justify-between gap-1 text-zinc-600">
            <span className="truncate text-xs font-bold uppercase">
              Vendido hoy
            </span>
            <Receipt className="h-4 w-4 shrink-0 text-emerald-700" />
          </div>
          <p className="mt-1 break-words text-lg font-extrabold text-emerald-800 sm:mt-1.5 sm:text-2xl">
            {formatARS(todaySalesTotal)}
          </p>
          <p className="mt-0.5 text-xs font-medium text-zinc-600">
            {todaySalesCount} {todaySalesCount === 1 ? "venta" : "ventas"} ·{" "}
            {todayMetrics?.budgetsCount ?? 0} presup.
          </p>
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-3 sm:p-4">
          <div className="flex items-center justify-between gap-1 text-zinc-600">
            <span className="truncate text-xs font-bold uppercase">
              Ticket prom.
            </span>
            <TrendingUp className="h-4 w-4 shrink-0 text-slate-800" />
          </div>
          <p className="mt-1 break-words text-lg font-extrabold text-zinc-950 sm:mt-1.5 sm:text-2xl">
            {formatARS(avgTicket)}
          </p>
          <p className="mt-0.5 text-xs font-medium text-zinc-600">
            Carrito: {cart.length} art. ({cartUnitsCount} u.)
          </p>
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-3 sm:p-4">
          <div className="flex items-center justify-between gap-1 text-zinc-600">
            <span className="truncate text-xs font-bold uppercase">
              Efectivo caja
            </span>
            <Wallet className="h-4 w-4 shrink-0 text-emerald-700" />
          </div>
          <p className="mt-1 break-words text-lg font-extrabold text-zinc-950 sm:mt-1.5 sm:text-2xl">
            {formatARS(todayMetrics?.expectedCash ?? 0)}
          </p>
          <p className="mt-0.5 truncate text-xs font-medium text-zinc-600">
            Efvo: {formatARS(todayMetrics?.cashSalesTotal ?? 0)}
          </p>
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-3 sm:p-4">
          <div className="flex items-center justify-between gap-1 text-zinc-600">
            <span className="truncate text-xs font-bold uppercase">
              Digital / Cta.
            </span>
            <CreditCard className="h-4 w-4 shrink-0 text-amber-700" />
          </div>
          <p className="mt-1 break-words text-lg font-extrabold text-zinc-950 sm:mt-1.5 sm:text-2xl">
            {formatARS(todayDigitalTotal)}
          </p>
          <p className="mt-0.5 truncate text-xs font-medium text-zinc-600">
            Cta. Cte.: {formatARS(todayMetrics?.currentAccountTotal ?? 0)}
          </p>
        </div>
      </div>

      <div className="grid gap-4 sm:gap-5 lg:grid-cols-3">
        {/* Columna izquierda: Escaneo + Carrito */}
      <div className="min-w-0 space-y-4 lg:col-span-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-zinc-900 sm:text-2xl">
              Punto de Venta (POS)
            </h1>
            <p className="text-xs text-zinc-500">
              Lector USB activo{" "}
              <span className="hidden sm:inline">
                · <kbd className="rounded bg-zinc-200 px-1 py-0.5">F2</kbd>{" "}
                Buscar ·{" "}
                <kbd className="rounded bg-zinc-200 px-1 py-0.5">F8</kbd> Emitir
              </span>
            </p>
          </div>
        </div>

        <div
          ref={searchContainerRef}
          className="relative rounded-xl border border-zinc-200 bg-white p-3"
        >
          <div className="relative">
            {searching ? (
              <Loader2 className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 animate-spin text-zinc-500" />
            ) : (
              <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-zinc-400" />
            )}
            <input
              ref={searchRef}
              value={searchText}
              onChange={(e) => {
                setSearchText(e.target.value);
                setDropdownOpen(true);
              }}
              onFocus={() => {
                if (hasActiveSearchOrFilter) setDropdownOpen(true);
              }}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown") {
                  e.preventDefault();
                  if (visibleSearchResults.length > 0) {
                    setDropdownOpen(true);
                    setHighlightedIndex((prev) =>
                      prev < visibleSearchResults.length - 1 ? prev + 1 : 0,
                    );
                  }
                } else if (e.key === "ArrowUp") {
                  e.preventDefault();
                  if (visibleSearchResults.length > 0) {
                    setDropdownOpen(true);
                    setHighlightedIndex((prev) =>
                      prev > 0 ? prev - 1 : visibleSearchResults.length - 1,
                    );
                  }
                } else if (e.key === "Escape") {
                  e.preventDefault();
                  setDropdownOpen(false);
                } else if (e.key === "Enter") {
                  e.preventDefault();
                  void handleSearchEnter();
                }
              }}
              placeholder="Buscar por nombre, marca, rubro, SKU o escanear código de barras..."
              className="w-full rounded-lg border border-zinc-300 bg-white py-2 pr-16 pl-9 text-sm text-zinc-900 placeholder:text-zinc-400 outline-none focus:border-zinc-900 focus:ring-2 focus:ring-zinc-900/10"
            />
            {searchText && (
              <button
                type="button"
                aria-label="Limpiar búsqueda"
                onClick={() => {
                  setSearchText("");
                  setSearchResults([]);
                  setSearchTotal(0);
                  setHasSearched(false);
                  setDropdownOpen(false);
                  searchRef.current?.focus();
                }}
                className="absolute top-2 right-9 rounded p-0.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
              >
                <X className="h-4 w-4" />
              </button>
            )}
            <Barcode className="pointer-events-none absolute top-2.5 right-3 h-4 w-4 text-zinc-400" />
          </div>

          <div className="mt-2.5 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
            <select
              aria-label="Filtrar por categoría"
              value={selectedCategoryId}
              onChange={(e) => {
                setSelectedCategoryId(e.target.value);
                if (e.target.value) setDropdownOpen(true);
              }}
              className="w-full min-w-0 rounded-lg border border-zinc-300 bg-white px-2.5 py-2 text-xs text-zinc-800 outline-none focus:border-zinc-900 sm:min-w-[160px] sm:flex-1 sm:py-1.5"
            >
              <option value="">Todas las categorías</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Filtrar por proveedor"
              value={selectedSupplierId}
              onChange={(e) => {
                setSelectedSupplierId(e.target.value);
                if (e.target.value) setDropdownOpen(true);
              }}
              className="w-full min-w-0 rounded-lg border border-zinc-300 bg-white px-2.5 py-2 text-xs text-zinc-800 outline-none focus:border-zinc-900 sm:min-w-[160px] sm:flex-1 sm:py-1.5"
            >
              <option value="">Todos los proveedores</option>
              {suppliers.map((sup) => (
                <option key={sup.id} value={sup.id}>
                  {sup.name}
                </option>
              ))}
            </select>

            {(selectedCategoryId || selectedSupplierId) && (
              <button
                type="button"
                onClick={() => {
                  setSelectedCategoryId("");
                  setSelectedSupplierId("");
                  if (!searchText.trim()) setDropdownOpen(false);
                  searchRef.current?.focus();
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs font-medium text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"
              >
                <X className="h-3.5 w-3.5" />
                Limpiar filtros
              </button>
            )}
          </div>

          {dropdownOpen && hasActiveSearchOrFilter && (
            <div className="absolute right-3 left-3 z-30 mt-2 overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-lg">
              {visibleSearchResults.length > 0 ? (
                <>
                  <div className="max-h-80 divide-y divide-zinc-100 overflow-y-auto">
                    {visibleSearchResults.map((p, idx) => {
                      const isHighlighted = idx === highlightedIndex;
                      return (
                        <button
                          key={p.id}
                          ref={(el) => {
                            resultItemRefs.current[idx] = el;
                          }}
                          type="button"
                          onMouseEnter={() => setHighlightedIndex(idx)}
                          onClick={() => addProductToCart(p)}
                          className={`flex w-full flex-col gap-2 px-3 py-2.5 text-left text-sm transition sm:flex-row sm:items-center sm:justify-between sm:gap-3 ${
                            isHighlighted ? "bg-zinc-100" : "hover:bg-zinc-50"
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p className="font-medium text-zinc-900 sm:truncate">
                                {renderHighlighted(p.name)}
                              </p>
                              {p.brand && (
                                <span className="rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] font-medium text-zinc-600">
                                  {renderHighlighted(p.brand)}
                                </span>
                              )}
                              {p.category?.name && (
                                <span className="rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-medium text-blue-700">
                                  {p.category.name}
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 break-all font-mono text-xs text-zinc-500">
                              {renderHighlighted(p.sku)}
                              {p.barcode ? ` · ${p.barcode}` : ""} ·{" "}
                              {(() => {
                                const inCart = cartQtyByProductId.get(p.id) ?? 0;
                                const remaining = affectsStock
                                  ? p.currentStock - inCart
                                  : p.currentStock;
                                return (
                                  <span
                                    className={
                                      remaining <= 0
                                        ? "font-semibold text-red-600"
                                        : remaining <= p.minStock
                                          ? "font-semibold text-amber-600"
                                          : "text-emerald-700"
                                    }
                                  >
                                    {affectsStock && inCart > 0
                                      ? `Stock restante: ${remaining} u. (-${inCart} en carrito)`
                                      : `Stock: ${remaining} u.`}
                                  </span>
                                );
                              })()}
                            </p>
                          </div>
                          <div className="flex shrink-0 items-center justify-between gap-2.5 sm:justify-end">
                            <span className="text-base font-bold text-zinc-950">
                              {formatARS(p.salePrice)}
                            </span>
                            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-zinc-900 text-white">
                              <Plus className="h-4 w-4" />
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-100 bg-zinc-50 px-3 py-1.5 text-[11px] text-zinc-500">
                    <span>
                      Mostrando {visibleSearchResults.length} de {searchTotal}{" "}
                      {searchTotal === 1 ? "resultado" : "resultados"}
                    </span>
                    <span className="hidden sm:inline">
                      ↑↓ navegar · Enter agregar · Esc cerrar
                    </span>
                  </div>
                </>
              ) : searching ? (
                <div className="px-4 py-4 text-center text-xs text-zinc-500">
                  Buscando productos...
                </div>
              ) : hasSearched ? (
                <div className="px-4 py-4 text-center text-xs text-zinc-500">
                  No se encontraron productos con los criterios seleccionados.
                </div>
              ) : null}
            </div>
          )}
        </div>

        {feedback && (
          <div
            className={`rounded-lg border px-3 py-2 text-xs ${
              feedback.type === "error"
                ? "border-red-200 bg-red-50 text-red-700"
                : "border-emerald-200 bg-emerald-50 text-emerald-800"
            }`}
          >
            {feedback.text}
          </div>
        )}

        <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white">
          {/* Vista tarjetas táctiles en móvil */}
          <div className="md:hidden">
            {cart.length === 0 ? (
              <div className="p-8 text-center text-zinc-400">
                <ShoppingCart className="mx-auto mb-2 h-8 w-8 opacity-40" />
                Escaneá o buscá un artículo para iniciar la venta.
              </div>
            ) : (
              <div className="divide-y divide-zinc-200">
                {cart.map((line) => {
                  const remainingStock = affectsStock
                    ? line.product.currentStock - line.quantity
                    : line.product.currentStock;

                  return (
                    <div key={line.product.id} className="space-y-3 p-3.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-semibold text-zinc-900">
                            {line.product.name}
                          </p>
                          <p className="font-mono text-xs text-zinc-500">
                            {line.product.sku} ·{" "}
                            {affectsStock ? (
                              <span
                                className={
                                  remainingStock < 0
                                    ? "font-bold text-red-700"
                                    : remainingStock <= line.product.minStock
                                      ? "font-semibold text-amber-700"
                                      : "font-semibold text-emerald-700"
                                }
                              >
                                Stock: {line.product.currentStock} →{" "}
                                {remainingStock} u.
                              </span>
                            ) : (
                              <span>
                                Stock: {line.product.currentStock} u.
                              </span>
                            )}
                          </p>
                        </div>
                        <button
                          type="button"
                          aria-label="Quitar producto"
                          onClick={() =>
                            setCart((prev) =>
                              prev.filter(
                                (l) => l.product.id !== line.product.id,
                              ),
                            )
                          }
                          className="shrink-0 rounded-lg border border-transparent p-1.5 text-zinc-600 hover:border-red-300 hover:bg-red-50 hover:text-red-700"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>

                      <div className="flex flex-wrap items-end justify-between gap-3">
                        <div>
                          <span className="mb-1 block text-[11px] font-semibold uppercase text-zinc-500">
                            Cantidad
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              aria-label="Restar cantidad"
                              onClick={() => {
                                setFeedback(null);
                                setCart((prev) =>
                                  prev
                                    .map((l) =>
                                      l.product.id === line.product.id
                                        ? { ...l, quantity: l.quantity - 1 }
                                        : l,
                                    )
                                    .filter((l) => l.quantity > 0),
                                );
                              }}
                              className="rounded-lg border-2 border-zinc-400 bg-zinc-50 p-2 text-zinc-900 hover:bg-zinc-200"
                            >
                              <Minus className="h-4 w-4" />
                            </button>
                            <input
                              type="number"
                              min="1"
                              max={
                                affectsStock
                                  ? line.product.currentStock
                                  : undefined
                              }
                              value={line.quantity}
                              onChange={(e) => {
                                const parsed = Math.max(
                                  1,
                                  Number(e.target.value) || 1,
                                );
                                if (
                                  affectsStock &&
                                  parsed > line.product.currentStock
                                ) {
                                  setFeedback({
                                    type: "error",
                                    text: `Stock insuficiente para "${line.product.name}". Máximo disponible: ${line.product.currentStock} u.`,
                                  });
                                  return;
                                }
                                setFeedback(null);
                                setCart((prev) =>
                                  prev.map((l) =>
                                    l.product.id === line.product.id
                                      ? { ...l, quantity: parsed }
                                      : l,
                                  ),
                                );
                              }}
                              className="w-14 rounded-lg border-2 border-zinc-400 py-1.5 text-center text-sm font-bold text-zinc-950"
                            />
                            <button
                              type="button"
                              aria-label="Sumar cantidad"
                              disabled={
                                affectsStock &&
                                line.quantity >= line.product.currentStock
                              }
                              onClick={() => {
                                if (
                                  affectsStock &&
                                  line.quantity + 1 > line.product.currentStock
                                ) {
                                  setFeedback({
                                    type: "error",
                                    text: `Stock insuficiente para "${line.product.name}". Máximo disponible: ${line.product.currentStock} u.`,
                                  });
                                  return;
                                }
                                setFeedback(null);
                                setCart((prev) =>
                                  prev.map((l) =>
                                    l.product.id === line.product.id
                                      ? { ...l, quantity: l.quantity + 1 }
                                      : l,
                                  ),
                                );
                              }}
                              className="rounded-lg border-2 border-zinc-400 bg-zinc-50 p-2 text-zinc-900 hover:bg-zinc-200 disabled:opacity-40"
                            >
                              <Plus className="h-4 w-4" />
                            </button>
                          </div>
                        </div>

                        <div>
                          <span className="mb-1 block text-[11px] font-semibold uppercase text-zinc-500">
                            Precio Unit.
                          </span>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            value={line.unitPrice}
                            onChange={(e) => {
                              const price = Math.max(
                                0,
                                Number(e.target.value) || 0,
                              );
                              setCart((prev) =>
                                prev.map((l) =>
                                  l.product.id === line.product.id
                                    ? { ...l, unitPrice: price }
                                    : l,
                                ),
                              );
                            }}
                            className="w-24 rounded-lg border-2 border-zinc-400 px-2 py-1.5 text-right text-sm font-bold text-zinc-950"
                          />
                        </div>

                        <div className="ml-auto text-right">
                          <span className="block text-[11px] font-semibold uppercase text-zinc-500">
                            Subtotal
                          </span>
                          <span className="text-base font-extrabold text-zinc-950">
                            {formatARS(line.quantity * line.unitPrice)}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Vista tabla en tablet y escritorio */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-zinc-200 bg-zinc-50 text-xs uppercase text-zinc-500">
                <tr>
                  <th className="px-4 py-3">Producto</th>
                  <th className="px-4 py-3 text-center">Cantidad</th>
                  <th className="px-4 py-3 text-right">Precio Unit.</th>
                  <th className="px-4 py-3 text-right">Subtotal</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {cart.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-12 text-center text-zinc-400">
                      <ShoppingCart className="mx-auto mb-2 h-8 w-8 opacity-40" />
                      Escaneá o buscá un artículo para iniciar la venta.
                    </td>
                  </tr>
                ) : (
                  cart.map((line) => {
                    const remainingStock = affectsStock
                      ? line.product.currentStock - line.quantity
                      : line.product.currentStock;

                    return (
                    <tr key={line.product.id}>
                      <td className="px-4 py-3">
                        <p className="font-medium text-zinc-900">
                          {line.product.name}
                        </p>
                        <p className="font-mono text-xs text-zinc-500">
                          {line.product.sku} ·{" "}
                          {affectsStock ? (
                            <span
                              className={
                                remainingStock < 0
                                  ? "font-bold text-red-700"
                                  : remainingStock <= line.product.minStock
                                    ? "font-semibold text-amber-700"
                                    : "font-semibold text-emerald-700"
                              }
                            >
                              Stock: {line.product.currentStock} →{" "}
                              {remainingStock} u.
                            </span>
                          ) : (
                            <span>
                              Stock: {line.product.currentStock} u. (Presupuesto:
                              no descuenta)
                            </span>
                          )}
                        </p>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center justify-center gap-2">
                          <button
                            type="button"
                            aria-label="Restar cantidad"
                            onClick={() => {
                              setFeedback(null);
                              setCart((prev) =>
                                prev
                                  .map((l) =>
                                    l.product.id === line.product.id
                                      ? { ...l, quantity: l.quantity - 1 }
                                      : l,
                                  )
                                  .filter((l) => l.quantity > 0),
                              );
                            }}
                            className="rounded-lg border-2 border-zinc-400 bg-zinc-50 p-2 text-zinc-900 hover:bg-zinc-200"
                          >
                            <Minus className="h-4 w-4" />
                          </button>
                          <input
                            type="number"
                            min="1"
                            max={affectsStock ? line.product.currentStock : undefined}
                            value={line.quantity}
                            onChange={(e) => {
                              const parsed = Math.max(
                                1,
                                Number(e.target.value) || 1,
                              );
                              if (
                                affectsStock &&
                                parsed > line.product.currentStock
                              ) {
                                setFeedback({
                                  type: "error",
                                  text: `Stock insuficiente para "${line.product.name}". Máximo disponible: ${line.product.currentStock} u.`,
                                });
                                return;
                              }
                              setFeedback(null);
                              setCart((prev) =>
                                prev.map((l) =>
                                  l.product.id === line.product.id
                                    ? { ...l, quantity: parsed }
                                    : l,
                                ),
                              );
                            }}
                            className="w-16 rounded-lg border-2 border-zinc-400 py-1.5 text-center text-base font-bold text-zinc-950"
                          />
                          <button
                            type="button"
                            aria-label="Sumar cantidad"
                            disabled={
                              affectsStock &&
                              line.quantity >= line.product.currentStock
                            }
                            onClick={() => {
                              if (
                                affectsStock &&
                                line.quantity + 1 > line.product.currentStock
                              ) {
                                setFeedback({
                                  type: "error",
                                  text: `Stock insuficiente para "${line.product.name}". Máximo disponible: ${line.product.currentStock} u.`,
                                });
                                return;
                              }
                              setFeedback(null);
                              setCart((prev) =>
                                prev.map((l) =>
                                  l.product.id === line.product.id
                                    ? { ...l, quantity: l.quantity + 1 }
                                    : l,
                                ),
                              );
                            }}
                            className="rounded-lg border-2 border-zinc-400 bg-zinc-50 p-2 text-zinc-900 hover:bg-zinc-200 disabled:opacity-40"
                          >
                            <Plus className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          value={line.unitPrice}
                          onChange={(e) => {
                            const price = Math.max(
                              0,
                              Number(e.target.value) || 0,
                            );
                            setCart((prev) =>
                              prev.map((l) =>
                                l.product.id === line.product.id
                                  ? { ...l, unitPrice: price }
                                  : l,
                              ),
                            );
                          }}
                          className="w-28 rounded-lg border-2 border-zinc-400 px-2.5 py-1.5 text-right text-sm font-bold text-zinc-950"
                        />
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-right text-base font-bold text-zinc-950">
                        {formatARS(line.quantity * line.unitPrice)}
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <button
                          type="button"
                          aria-label="Quitar producto"
                          onClick={() =>
                            setCart((prev) =>
                              prev.filter((l) => l.product.id !== line.product.id),
                            )
                          }
                          className="rounded-lg border border-transparent p-2 text-zinc-600 hover:border-red-300 hover:bg-red-50 hover:text-red-700"
                        >
                          <Trash2 className="h-5 w-5" />
                        </button>
                      </td>
                    </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Columna derecha: Cliente, Comprobante, Cobro (simple o combinado) */}
      <div className="min-w-0 space-y-4">
        <div className="space-y-4 rounded-xl border border-zinc-200 bg-white p-4 sm:p-5 lg:sticky lg:top-24">
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase text-zinc-500">
              Cliente {documentMode === "FACTURA_ARCA" ? "*" : ""}
            </label>
            <select
              value={selectedCustomerId}
              onChange={(e) => setSelectedCustomerId(e.target.value)}
              className={`w-full rounded-lg border bg-white px-3 py-2 text-sm ${
                documentMode === "FACTURA_ARCA" && !selectedCustomerId
                  ? "border-amber-500 ring-1 ring-amber-400"
                  : "border-zinc-300"
              }`}
            >
              <option value="">
                — Seleccioná un cliente o Consumidor Final —
              </option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.businessName}
                  {c.docNumber ? ` (${formatCuit(c.docNumber)})` : ""}
                </option>
              ))}
            </select>
            {documentMode === "FACTURA_ARCA" && !selectedCustomerId && (
              <p className="mt-1 text-xs font-medium text-amber-700">
                Seleccioná un cliente o Consumidor Final para habilitar la
                facturación.
              </p>
            )}
            {selectedCustomer && !selectedCustomer.isGenericFinal && (
              <p className="mt-1 text-xs text-zinc-500">
                IVA: {selectedCustomer.ivaCondition.replace(/_/g, " ")} · Saldo
                Cta. Cte.:{" "}
                <strong>{formatARS(selectedCustomer.currentBalance)}</strong>
              </p>
            )}
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase text-zinc-500">
              Tipo de comprobante
            </label>
            <div className="grid grid-cols-1 gap-1.5 min-[380px]:grid-cols-3">
              {(
                [
                  ["FACTURA_ARCA", "Factura ARCA"],
                  ["REMITO", "Remito"],
                  ["PRESUPUESTO", "Presupuesto"],
                ] as const
              ).map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setDocumentMode(mode)}
                  className={`rounded-lg border px-2 py-2 text-xs font-medium transition ${
                    documentMode === mode
                      ? "border-zinc-900 bg-zinc-900 text-white"
                      : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <p className="mt-1 text-[11px] text-zinc-500">
              {documentMode === "FACTURA_ARCA" &&
                "Asigna Factura A/B/C automáticamente, descuenta stock y solicita CAE."}
              {documentMode === "REMITO" &&
                "Entrega interna con numeración correlativa y descuento de stock."}
              {documentMode === "PRESUPUESTO" &&
                "No fiscal. No descuenta stock hasta convertirse en venta."}
            </p>
          </div>

          {documentMode !== "PRESUPUESTO" && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold uppercase text-zinc-500">
                  Medio de pago
                </label>
                {!splitPayments ? (
                  <button
                    type="button"
                    onClick={enableSplitPayments}
                    className="text-[11px] font-medium text-zinc-700 underline hover:text-zinc-950"
                  >
                    + Dividir pago
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setSplitPayments(null)}
                    className="text-[11px] font-medium text-zinc-500 underline hover:text-zinc-900"
                  >
                    Pago único
                  </button>
                )}
              </div>

              {!splitPayments ? (
                <>
                  <select
                    value={singleMethod}
                    onChange={(e) =>
                      setSingleMethod(e.target.value as PaymentMethod)
                    }
                    className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="EFECTIVO">Efectivo</option>
                    <option value="TRANSFERENCIA">Transferencia</option>
                    <option value="TARJETA_DEBITO">Tarjeta Débito</option>
                    <option value="TARJETA_CREDITO">Tarjeta Crédito</option>
                    <option
                      value="CUENTA_CORRIENTE"
                      disabled={selectedCustomer?.isGenericFinal}
                    >
                      Cuenta Corriente
                      {selectedCustomer?.isGenericFinal
                        ? " (elegí un cliente)"
                        : ""}
                    </option>
                  </select>

                  {singleMethod !== "EFECTIVO" &&
                    singleMethod !== "CUENTA_CORRIENTE" && (
                      <input
                        value={singleRef}
                        onChange={(e) => setSingleRef(e.target.value)}
                        placeholder="Referencia / nro cupón (opcional)"
                        className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-xs"
                      />
                    )}
                </>
              ) : (
                <div className="space-y-2 rounded-lg bg-zinc-50 p-2.5">
                  {splitPayments.map((line, idx) => (
                    <div key={line.id} className="flex flex-wrap items-center gap-1.5 sm:flex-nowrap">
                      <select
                        value={line.method}
                        onChange={(e) =>
                          setSplitPayments((prev) =>
                            (prev ?? []).map((p, i) =>
                              i === idx
                                ? {
                                    ...p,
                                    method: e.target.value as PaymentMethod,
                                  }
                                : p,
                            ),
                          )
                        }
                        className="min-w-0 flex-1 rounded-lg border border-zinc-300 bg-white px-2 py-1.5 text-xs"
                      >
                        <option value="EFECTIVO">Efectivo</option>
                        <option value="TRANSFERENCIA">Transferencia</option>
                        <option value="TARJETA_DEBITO">Débito</option>
                        <option value="TARJETA_CREDITO">Crédito</option>
                        <option
                          value="CUENTA_CORRIENTE"
                          disabled={selectedCustomer?.isGenericFinal}
                        >
                          Cta. Cte.
                        </option>
                      </select>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={line.amount}
                        onChange={(e) =>
                          setSplitPayments((prev) =>
                            (prev ?? []).map((p, i) =>
                              i === idx ? { ...p, amount: e.target.value } : p,
                            ),
                          )
                        }
                        placeholder="Monto"
                        className="w-24 rounded-lg border border-zinc-300 bg-white px-2 py-1.5 text-right text-xs font-medium"
                      />
                      {splitPayments.length > 2 && (
                        <button
                          type="button"
                          onClick={() =>
                            setSplitPayments((prev) =>
                              (prev ?? []).filter((_, i) => i !== idx),
                            )
                          }
                          className="rounded p-1 text-zinc-400 hover:text-red-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                  <div className="flex items-center justify-between pt-1 text-[11px]">
                    <button
                      type="button"
                      onClick={() =>
                        setSplitPayments((prev) => [
                          ...(prev ?? []),
                          {
                            id: `p-${Date.now()}`,
                            method: "TRANSFERENCIA",
                            amount:
                              splitRemaining > 0 ? String(splitRemaining) : "",
                            reference: "",
                          },
                        ])
                      }
                      className="font-medium text-zinc-700 underline"
                    >
                      + Otro medio
                    </button>
                    <span
                      className={
                        Math.abs(splitRemaining) <= 0.05
                          ? "font-medium text-emerald-700"
                          : "font-semibold text-amber-700"
                      }
                    >
                      {Math.abs(splitRemaining) <= 0.05
                        ? "Cuadra exacto"
                        : `Diferencia: ${formatARS(splitRemaining)}`}
                    </span>
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-bold uppercase text-zinc-700">
                Descuento / Recargo
              </label>
              {adjustmentValue && (
                <button
                  type="button"
                  onClick={() => setAdjustmentValue("")}
                  className="text-[11px] font-semibold text-red-700 hover:underline"
                >
                  Quitar
                </button>
              )}
            </div>

            <div className="flex flex-wrap gap-1">
              {[
                { label: "-5%", kind: "DISCOUNT" as const, val: "5" },
                { label: "-10%", kind: "DISCOUNT" as const, val: "10" },
                { label: "-15%", kind: "DISCOUNT" as const, val: "15" },
                { label: "-20%", kind: "DISCOUNT" as const, val: "20" },
                { label: "+10%", kind: "SURCHARGE" as const, val: "10" },
                { label: "+15%", kind: "SURCHARGE" as const, val: "15" },
              ].map((preset) => {
                const isSelected =
                  adjustmentMode === "PERCENT" &&
                  adjustmentKind === preset.kind &&
                  adjustmentValue === preset.val;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      setAdjustmentKind(preset.kind);
                      setAdjustmentMode("PERCENT");
                      setAdjustmentValue(isSelected ? "" : preset.val);
                    }}
                    className={`rounded-lg border px-2 py-1 text-xs font-bold transition ${
                      isSelected
                        ? preset.kind === "DISCOUNT"
                          ? "border-emerald-700 bg-emerald-700 text-white"
                          : "border-amber-700 bg-amber-700 text-white"
                        : "border-zinc-300 bg-white text-zinc-800 hover:bg-zinc-100"
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-12 gap-1.5">
              <select
                value={adjustmentKind}
                onChange={(e) =>
                  setAdjustmentKind(e.target.value as "DISCOUNT" | "SURCHARGE")
                }
                className="col-span-5 rounded-lg border border-zinc-300 bg-white px-2 py-1.5 text-xs font-semibold text-zinc-900"
              >
                <option value="DISCOUNT">Descuento (-)</option>
                <option value="SURCHARGE">Recargo (+)</option>
              </select>
              <select
                value={adjustmentMode}
                onChange={(e) =>
                  setAdjustmentMode(e.target.value as "PERCENT" | "FIXED")
                }
                className="col-span-3 rounded-lg border border-zinc-300 bg-white px-2 py-1.5 text-xs font-semibold text-zinc-900"
              >
                <option value="PERCENT">%</option>
                <option value="FIXED">$</option>
              </select>
              <input
                type="number"
                min="0"
                step="0.5"
                max={
                  adjustmentKind === "DISCOUNT" && adjustmentMode === "PERCENT"
                    ? "100"
                    : undefined
                }
                value={adjustmentValue}
                onChange={(e) => setAdjustmentValue(e.target.value)}
                placeholder="0"
                className="col-span-4 rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-right text-xs font-bold text-zinc-900"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold uppercase text-zinc-500">
              Notas (opcional)
            </label>
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ej: Retira por mostrador / obra calle 12"
              className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-xs"
            />
          </div>

          <div className="border-t-2 border-zinc-300 pt-4">
            {documentMode === "FACTURA_ARCA" && (
              <div className="mb-3">
                {checkingArca ? (
                  <div className="flex items-center gap-2 rounded-xl border border-zinc-300 bg-zinc-50 px-3 py-2 text-xs font-medium text-zinc-700">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Verificando conexión con ARCA...
                  </div>
                ) : arcaBlocked ? (
                  <div className="space-y-2 rounded-xl border-2 border-red-600 bg-red-50 p-3 text-xs text-red-900">
                    <div className="flex items-start gap-2">
                      <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-red-700" />
                      <div>
                        <p className="font-extrabold uppercase text-red-800">
                          ARCA sin conexión o sin certificado
                        </p>
                        <p className="mt-0.5 font-medium">
                          Se bloqueó &ldquo;Emitir Factura ARCA&rdquo; para
                          evitar facturar solo en el software sin CAE.
                        </p>
                        {arcaStatus?.message && (
                          <p className="mt-1 font-mono text-[11px] text-red-700">
                            {arcaStatus.message}
                          </p>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void checkArcaStatus()}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-red-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-red-800"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Re-verificar conexión ARCA
                    </button>
                  </div>
                ) : arcaStatus?.environment === "MOCK" ? (
                  <div className="flex items-start gap-2 rounded-xl border-2 border-amber-500 bg-amber-50 p-3 text-xs font-bold text-amber-950">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                    <span>
                      MODO SIMULADO (MOCK): las facturas NO impactan en ARCA.
                      Activá tu perfil de Homologación o Producción en AFIP y
                      Config.
                    </span>
                  </div>
                ) : arcaStatus ? (
                  <div className="flex items-center justify-between gap-2 rounded-xl border-2 border-emerald-500 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-900">
                    <span className="inline-flex items-center gap-1.5">
                      <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-700" />
                      ARCA OK ({arcaStatus.environment} · PV{" "}
                      {String(arcaStatus.pointOfSale).padStart(4, "0")})
                    </span>
                    <button
                      type="button"
                      onClick={() => void checkArcaStatus()}
                      title="Volver a verificar estado de ARCA"
                      className="rounded p-1 text-emerald-800 hover:bg-emerald-100"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ) : null}
              </div>
            )}

            {adjustmentAmount !== 0 && (
              <div className="mb-2 space-y-1 rounded-lg bg-zinc-50 px-3 py-2 text-xs">
                <div className="flex justify-between text-zinc-600">
                  <span>Subtotal</span>
                  <span className="font-semibold">{formatARS(cartSubtotal)}</span>
                </div>
                <div
                  className={`flex justify-between font-bold ${
                    adjustmentAmount < 0 ? "text-emerald-700" : "text-amber-700"
                  }`}
                >
                  <span>
                    {adjustmentAmount < 0 ? "Descuento" : "Recargo"}
                    {adjustmentMode === "PERCENT" && adjustmentValue
                      ? ` (${adjustmentAmount < 0 ? "-" : "+"}${Number(adjustmentValue)}%)`
                      : ""}
                  </span>
                  <span>
                    {adjustmentAmount < 0 ? "-" : "+"}
                    {formatARS(Math.abs(adjustmentAmount))}
                  </span>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="text-base font-bold uppercase text-zinc-700">
                Total
              </span>
              <span className="text-2xl font-extrabold tracking-tight text-zinc-950 sm:text-3xl">
                {formatARS(cartTotal)}
              </span>
            </div>

            <label className="mt-3 flex cursor-pointer items-center justify-between gap-2 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs font-semibold text-zinc-800 hover:bg-zinc-100">
              <span className="inline-flex items-center gap-2">
                <Printer className="h-4 w-4 text-zinc-700" />
                Imprimir automáticamente al confirmar
              </span>
              <input
                type="checkbox"
                checked={autoPrint}
                onChange={(e) => toggleAutoPrint(e.target.checked)}
                className="h-4 w-4 accent-zinc-900"
              />
            </label>

            <button
              type="button"
              disabled={
                submitting ||
                cart.length === 0 ||
                arcaBlocked ||
                (documentMode === "FACTURA_ARCA" && !selectedCustomerId)
              }
              onClick={() => void handleEmitSale()}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl border-2 border-zinc-950 bg-zinc-900 px-4 py-3.5 text-base font-bold text-white transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <CheckCircle2 className="h-5 w-5" />
              {submitting
                ? "Procesando..."
                : documentMode === "PRESUPUESTO"
                  ? "Guardar Presupuesto (F8)"
                  : documentMode === "REMITO"
                    ? "Emitir Remito (F8)"
                    : "Emitir Factura ARCA (F8)"}
            </button>
          </div>
        </div>
      </div>
      </div>

      {emittedDoc && (
        <DocumentPrintModal
          document={emittedDoc}
          autoPrint={autoPrint}
          onClose={() => setEmittedDoc(null)}
        />
      )}
    </div>
  );
}
