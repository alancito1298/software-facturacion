"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import {
  AlertTriangle,
  ArrowUpDown,
  Barcode,
  DollarSign,
  FolderPlus,
  Link2,
  Pencil,
  Plus,
  Search,
  Truck,
  X,
} from "lucide-react";
import { ProductFormModal } from "@/components/products/ProductFormModal";
import { ProductRelationsModal } from "@/components/products/ProductRelationsModal";
import { QuickPriceModal } from "@/components/products/QuickPriceModal";
import { StockOperationModal } from "@/components/products/StockOperationModal";
import { useAuth } from "@/context/AuthContext";
import { useBarcodeScanner } from "@/hooks/useBarcodeScanner";
import { apiFetch, ApiError } from "@/lib/api-client";
import { formatARS } from "@/lib/formatters";
import { filterProductsLocally } from "@/lib/product-search";
import type { Category, PaginatedResponse, Product, Supplier } from "@/types/api";

export default function ProductosPage() {
  const { isAdmin } = useAuth();
  const searchInputRef = useRef<HTMLInputElement>(null);

  const [allProducts, setAllProducts] = useState<Product[]>([]);
  const [catalogComplete, setCatalogComplete] = useState(false);
  const [serverProducts, setServerProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [query, setQuery] = useState("");
  const [selectedCategoryId, setSelectedCategoryId] = useState("");
  const [selectedSupplierId, setSelectedSupplierId] = useState("");
  const [onlyLowStock, setOnlyLowStock] = useState(
    () =>
      typeof window !== "undefined" &&
      new URLSearchParams(window.location.search).get("lowStock") === "1",
  );
  const [loading, setLoading] = useState(true);
  const [scanFeedback, setScanFeedback] = useState<string | null>(null);

  const [formProduct, setFormProduct] = useState<Product | null | undefined>(
    undefined,
  );
  const [priceProduct, setPriceProduct] = useState<Product | null>(null);
  const [stockProduct, setStockProduct] = useState<Product | null>(null);
  const [relationsProductId, setRelationsProductId] = useState<string | null>(
    null,
  );

  // Modales rápidos: Nueva categoría y Nuevo distribuidor
  const [showCategoryModal, setShowCategoryModal] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [savingCategory, setSavingCategory] = useState(false);
  const [categoryError, setCategoryError] = useState<string | null>(null);

  const [showSupplierModal, setShowSupplierModal] = useState(false);
  const [newSupplierName, setNewSupplierName] = useState("");
  const [newSupplierCuit, setNewSupplierCuit] = useState("");
  const [newSupplierPhone, setNewSupplierPhone] = useState("");
  const [newSupplierEmail, setNewSupplierEmail] = useState("");
  const [newSupplierAddress, setNewSupplierAddress] = useState("");
  const [savingSupplier, setSavingSupplier] = useState(false);
  const [supplierError, setSupplierError] = useState<string | null>(null);

  const handleCreateCategory = async (e: FormEvent) => {
    e.preventDefault();
    if (!newCategoryName.trim()) return;
    setSavingCategory(true);
    setCategoryError(null);
    try {
      const created = await apiFetch<Category>("/products/categories", {
        method: "POST",
        body: JSON.stringify({ name: newCategoryName.trim() }),
      });
      setCategories((prev) =>
        prev.some((c) => c.id === created.id)
          ? prev
          : [...prev, created].sort((a, b) => a.name.localeCompare(b.name)),
      );
      setNewCategoryName("");
      setShowCategoryModal(false);
      setScanFeedback(`Categoría "${created.name}" creada.`);
      setTimeout(() => setScanFeedback(null), 3000);
    } catch (err) {
      setCategoryError(
        err instanceof ApiError
          ? err.message
          : "No se pudo crear la categoría.",
      );
    } finally {
      setSavingCategory(false);
    }
  };

  const handleCreateSupplier = async (e: FormEvent) => {
    e.preventDefault();
    if (!newSupplierName.trim()) return;
    setSavingSupplier(true);
    setSupplierError(null);
    try {
      const created = await apiFetch<Supplier>("/suppliers", {
        method: "POST",
        body: JSON.stringify({
          name: newSupplierName.trim(),
          cuit: newSupplierCuit.replace(/\D/g, "") || undefined,
          phone: newSupplierPhone.trim() || undefined,
          email: newSupplierEmail.trim() || undefined,
          address: newSupplierAddress.trim() || undefined,
        }),
      });
      setSuppliers((prev) =>
        prev.some((s) => s.id === created.id)
          ? prev
          : [...prev, created].sort((a, b) => a.name.localeCompare(b.name)),
      );
      setNewSupplierName("");
      setNewSupplierCuit("");
      setNewSupplierPhone("");
      setNewSupplierEmail("");
      setNewSupplierAddress("");
      setShowSupplierModal(false);
      setScanFeedback(`Distribuidor "${created.name}" creado.`);
      setTimeout(() => setScanFeedback(null), 3000);
    } catch (err) {
      setSupplierError(
        err instanceof ApiError
          ? err.message
          : "No se pudo crear el distribuidor.",
      );
    } finally {
      setSavingSupplier(false);
    }
  };

  const preloadCatalog = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<PaginatedResponse<Product>>(
        "/products?limit=500",
      );
      setAllProducts(res.data);
      const complete = res.meta.total <= res.data.length;
      setCatalogComplete(complete);
      if (!complete) {
        setServerProducts(res.data);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  const loadProductsFromServer = useCallback(
    async (
      searchText: string,
      lowStock: boolean,
      categoryId: string,
      supplierId: string,
    ) => {
      setLoading(true);
      try {
        const params = new URLSearchParams({ limit: "50" });
        if (searchText.trim()) params.set("q", searchText.trim());
        if (lowStock) params.set("lowStock", "true");
        if (categoryId) params.set("categoryId", categoryId);
        if (supplierId) params.set("supplierId", supplierId);
        const res = await apiFetch<PaginatedResponse<Product>>(
          `/products?${params.toString()}`,
        );
        setServerProducts(res.data);
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    let active = true;
    void preloadCatalog();
    apiFetch<Category[]>("/products/categories")
      .then((data) => {
        if (active) setCategories(data);
      })
      .catch(() => {});
    apiFetch<Supplier[]>("/suppliers")
      .then((data) => {
        if (active) setSuppliers(data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [preloadCatalog]);

  useEffect(() => {
    if (catalogComplete) return;
    const timer = setTimeout(() => {
      void loadProductsFromServer(
        query,
        onlyLowStock,
        selectedCategoryId,
        selectedSupplierId,
      );
    }, 200);
    return () => clearTimeout(timer);
  }, [
    catalogComplete,
    query,
    onlyLowStock,
    selectedCategoryId,
    selectedSupplierId,
    loadProductsFromServer,
  ]);

  const products = useMemo(() => {
    if (!catalogComplete) return serverProducts;
    return filterProductsLocally(allProducts, {
      query,
      categoryId: selectedCategoryId,
      supplierId: selectedSupplierId,
      lowStockOnly: onlyLowStock,
    });
  }, [
    catalogComplete,
    serverProducts,
    allProducts,
    query,
    selectedCategoryId,
    selectedSupplierId,
    onlyLowStock,
  ]);

  // Atajo F2 para enfocar buscador en mostrador
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F2") {
        e.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const handleBarcodeScan = useCallback((code: string) => {
    setQuery(code);
    setScanFeedback(`Código escaneado: ${code}`);
    setTimeout(() => setScanFeedback(null), 2500);
  }, []);

  useBarcodeScanner(
    handleBarcodeScan,
    formProduct === undefined &&
      !priceProduct &&
      !stockProduct &&
      !relationsProductId,
  );

  const refresh = () => {
    if (catalogComplete) {
      void preloadCatalog();
    } else {
      void loadProductsFromServer(
        query,
        onlyLowStock,
        selectedCategoryId,
        selectedSupplierId,
      );
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">
            Productos y Stock
          </h1>
          <p className="text-sm text-zinc-500">
            Buscá por código de barras (lector USB activo), SKU o descripción.
            Atajo <kbd className="rounded bg-zinc-200 px-1.5 py-0.5 text-xs">F2</kbd>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setCategoryError(null);
              setShowCategoryModal(true);
            }}
            className="inline-flex items-center gap-2 rounded-lg border-2 border-zinc-300 bg-white px-3.5 py-2 text-sm font-bold text-zinc-900 hover:bg-zinc-100"
          >
            <FolderPlus className="h-4 w-4" />
            Nueva categoría
          </button>
          <button
            type="button"
            onClick={() => {
              setSupplierError(null);
              setShowSupplierModal(true);
            }}
            className="inline-flex items-center gap-2 rounded-lg border-2 border-zinc-300 bg-white px-3.5 py-2 text-sm font-bold text-zinc-900 hover:bg-zinc-100"
          >
            <Truck className="h-4 w-4" />
            Nuevo distribuidor
          </button>
          <button
            type="button"
            onClick={() => setFormProduct(null)}
            className="inline-flex items-center gap-2 rounded-lg bg-zinc-900 px-4 py-2 text-sm font-bold text-white hover:bg-zinc-800"
          >
            <Plus className="h-4 w-4" />
            Nuevo producto
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2.5 rounded-xl border border-zinc-200 bg-white p-3 sm:gap-3">
        <div className="relative w-full min-w-0 sm:min-w-[240px] sm:flex-1">
          <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-zinc-400" />
          <input
            ref={searchInputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Escanear código o buscar por SKU / nombre / marca..."
            className="w-full rounded-lg border border-zinc-300 py-2 pr-9 pl-9 text-sm outline-none focus:border-zinc-900"
          />
          <Barcode className="pointer-events-none absolute top-2.5 right-3 h-4 w-4 text-zinc-400" />
        </div>

        <select
          aria-label="Filtrar por categoría"
          value={selectedCategoryId}
          onChange={(e) => setSelectedCategoryId(e.target.value)}
          className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs text-zinc-800 outline-none focus:border-zinc-900 sm:w-auto"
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
          onChange={(e) => setSelectedSupplierId(e.target.value)}
          className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs text-zinc-800 outline-none focus:border-zinc-900 sm:w-auto"
        >
          <option value="">Todos los proveedores</option>
          {suppliers.map((sup) => (
            <option key={sup.id} value={sup.id}>
              {sup.name}
            </option>
          ))}
        </select>

        <button
          type="button"
          onClick={() => setOnlyLowStock((prev) => !prev)}
          className={`inline-flex w-full items-center justify-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition sm:w-auto ${
            onlyLowStock
              ? "border-amber-500 bg-amber-50 text-amber-800"
              : "border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-50"
          }`}
        >
          <AlertTriangle className="h-3.5 w-3.5" />
          Solo stock bajo
        </button>

        {scanFeedback && (
          <span className="rounded-lg bg-emerald-50 px-2.5 py-1.5 text-xs font-medium text-emerald-700">
            {scanFeedback}
          </span>
        )}
      </div>

      <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white">
        {/* Vista tarjetas en móvil */}
        <div className="md:hidden">
          {loading ? (
            <p className="p-6 text-center text-sm text-zinc-500">
              Cargando productos...
            </p>
          ) : products.length === 0 ? (
            <p className="p-6 text-center text-sm text-zinc-500">
              No se encontraron artículos con los filtros actuales.
            </p>
          ) : (
            <div className="divide-y divide-zinc-200">
              {products.map((product) => (
                <div key={product.id} className="space-y-2.5 p-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold text-zinc-900">
                        {product.name}
                      </p>
                      <p className="text-xs text-zinc-500">
                        {[product.brand, product.category?.name]
                          .filter(Boolean)
                          .join(" · ") || "Sin clasificar"}
                      </p>
                      <p className="mt-0.5 font-mono text-xs text-zinc-500">
                        {product.sku}
                        {product.barcode ? ` · ${product.barcode}` : ""}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-bold ${
                        product.isLowStock
                          ? "border-red-400 bg-red-100 text-red-800"
                          : "border-emerald-400 bg-emerald-100 text-emerald-900"
                      }`}
                    >
                      {product.currentStock} u.
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="space-x-3">
                      <span className="text-zinc-500">
                        Costo: <strong>{formatARS(product.costPrice)}</strong>
                      </span>
                      <span className="text-sm font-extrabold text-zinc-950">
                        {formatARS(product.salePrice)}
                      </span>
                    </div>
                    <span className="text-zinc-500">
                      Mín: {product.minStock}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() => setRelationsProductId(product.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-800 hover:bg-zinc-100"
                    >
                      <Link2 className="h-3.5 w-3.5" />
                      Prov.
                    </button>
                    <button
                      type="button"
                      onClick={() => setPriceProduct(product)}
                      className="inline-flex items-center gap-1 rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-800 hover:bg-zinc-100"
                    >
                      <DollarSign className="h-3.5 w-3.5" />
                      Precio
                    </button>
                    <button
                      type="button"
                      onClick={() => setStockProduct(product)}
                      className="inline-flex items-center gap-1 rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-800 hover:bg-zinc-100"
                    >
                      <ArrowUpDown className="h-3.5 w-3.5" />
                      Stock
                    </button>
                    <button
                      type="button"
                      onClick={() => setFormProduct(product)}
                      className="ml-auto inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-800"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Editar
                    </button>
                  </div>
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
                <th className="px-4 py-3">SKU / Barras</th>
                <th className="px-4 py-3">Producto</th>
                <th className="px-4 py-3 text-right">Costo</th>
                <th className="px-4 py-3 text-right">Precio Venta</th>
                <th className="px-4 py-3 text-right">Stock</th>
                <th className="px-4 py-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-zinc-500">
                    Cargando productos...
                  </td>
                </tr>
              ) : products.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-zinc-500">
                    No se encontraron artículos con los filtros actuales.
                  </td>
                </tr>
              ) : (
                products.map((product) => (
                  <tr key={product.id} className="hover:bg-zinc-50">
                    <td className="px-4 py-3 align-top">
                      <p className="font-mono text-xs font-semibold text-zinc-900">
                        {product.sku}
                      </p>
                      <p className="font-mono text-[11px] text-zinc-400">
                        {product.barcode ?? "Sin código"}
                      </p>
                    </td>
                    <td className="px-4 py-3 align-top">
                      <p className="font-medium text-zinc-900">{product.name}</p>
                      <p className="text-xs text-zinc-500">
                        {[product.brand, product.category?.name]
                          .filter(Boolean)
                          .join(" · ") || "Sin clasificar"}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 text-right text-sm font-medium text-zinc-700">
                      {formatARS(product.costPrice)}
                    </td>
                    <td className="px-4 py-3.5 text-right text-base font-bold text-zinc-950">
                      {formatARS(product.salePrice)}
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <span
                        className={`inline-flex items-center rounded-full border px-3 py-1 text-sm font-bold ${
                          product.isLowStock
                            ? "border-red-400 bg-red-100 text-red-800"
                            : "border-emerald-400 bg-emerald-100 text-emerald-900"
                        }`}
                      >
                        {product.currentStock} u.
                      </span>
                      <p className="mt-1 text-xs font-medium text-zinc-600">
                        Mín: {product.minStock}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          title="Proveedores y equivalencias"
                          onClick={() => setRelationsProductId(product.id)}
                          className="rounded-lg border border-zinc-300 bg-white p-2 text-zinc-800 hover:bg-zinc-100"
                        >
                          <Link2 className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          title="Edición rápida de precio"
                          onClick={() => setPriceProduct(product)}
                          className="rounded-lg border border-zinc-300 bg-white p-2 text-zinc-800 hover:bg-zinc-100"
                        >
                          <DollarSign className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          title="Ingreso compra / Ajuste de stock"
                          onClick={() => setStockProduct(product)}
                          className="rounded-lg border border-zinc-300 bg-white p-2 text-zinc-800 hover:bg-zinc-100"
                        >
                          <ArrowUpDown className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          title="Editar producto"
                          onClick={() => setFormProduct(product)}
                          className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-2 text-xs font-bold text-white hover:bg-slate-800"
                        >
                          <Pencil className="h-4 w-4" />
                          Editar
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {formProduct !== undefined && (
        <ProductFormModal
          product={formProduct}
          categories={categories}
          suppliers={suppliers}
          onCategoryCreated={(cat) =>
            setCategories((prev) =>
              prev.some((c) => c.id === cat.id)
                ? prev
                : [...prev, cat].sort((a, b) => a.name.localeCompare(b.name)),
            )
          }
          onSupplierCreated={(sup) =>
            setSuppliers((prev) =>
              prev.some((s) => s.id === sup.id)
                ? prev
                : [...prev, sup].sort((a, b) => a.name.localeCompare(b.name)),
            )
          }
          onClose={() => setFormProduct(undefined)}
          onSaved={() => {
            setFormProduct(undefined);
            refresh();
          }}
        />
      )}

      {showCategoryModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-4">
          <div className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-2xl border border-zinc-200 bg-white p-4 shadow-xl sm:p-6">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-bold text-zinc-950">
                Nueva categoría / rubro
              </h2>
              <button
                type="button"
                onClick={() => setShowCategoryModal(false)}
                className="rounded-lg p-1 text-zinc-500 hover:bg-zinc-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreateCategory} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-bold text-zinc-700">
                  Nombre de la categoría *
                </label>
                <input
                  required
                  autoFocus
                  value={newCategoryName}
                  onChange={(e) => setNewCategoryName(e.target.value)}
                  placeholder="Ej: Electricidad, Cuadernos, Adhesivos..."
                  className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                />
              </div>
              {categoryError && (
                <div className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
                  {categoryError}
                </div>
              )}
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCategoryModal(false)}
                  className="rounded-lg border border-zinc-300 px-4 py-2 text-sm font-semibold text-zinc-700 hover:bg-zinc-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingCategory}
                  className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-bold text-white hover:bg-zinc-800 disabled:opacity-50"
                >
                  {savingCategory ? "Guardando..." : "Crear categoría"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showSupplierModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-4">
          <div className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-2xl border border-zinc-200 bg-white p-4 shadow-xl sm:p-6">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-bold text-zinc-950">
                Nuevo distribuidor / proveedor
              </h2>
              <button
                type="button"
                onClick={() => setShowSupplierModal(false)}
                className="rounded-lg p-1 text-zinc-500 hover:bg-zinc-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreateSupplier} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-bold text-zinc-700">
                  Nombre / Razón Social *
                </label>
                <input
                  required
                  autoFocus
                  value={newSupplierName}
                  onChange={(e) => setNewSupplierName(e.target.value)}
                  placeholder="Ej: Distribuidora Mayorista del Sur S.A."
                  className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-zinc-700">
                    CUIT (opcional)
                  </label>
                  <input
                    value={newSupplierCuit}
                    onChange={(e) => setNewSupplierCuit(e.target.value)}
                    placeholder="30-12345678-9"
                    className="w-full rounded-lg border border-zinc-300 px-3 py-2 font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-zinc-700">
                    Teléfono (opcional)
                  </label>
                  <input
                    value={newSupplierPhone}
                    onChange={(e) => setNewSupplierPhone(e.target.value)}
                    placeholder="11-4555-1234"
                    className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-zinc-700">
                  Email (opcional)
                </label>
                <input
                  type="email"
                  value={newSupplierEmail}
                  onChange={(e) => setNewSupplierEmail(e.target.value)}
                  placeholder="ventas@distribuidor.com.ar"
                  className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-zinc-700">
                  Dirección (opcional)
                </label>
                <input
                  value={newSupplierAddress}
                  onChange={(e) => setNewSupplierAddress(e.target.value)}
                  placeholder="Av. Warnes 1450"
                  className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                />
              </div>
              {supplierError && (
                <div className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
                  {supplierError}
                </div>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowSupplierModal(false)}
                  className="rounded-lg border border-zinc-300 px-4 py-2 text-sm font-semibold text-zinc-700 hover:bg-zinc-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingSupplier}
                  className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-bold text-white hover:bg-zinc-800 disabled:opacity-50"
                >
                  {savingSupplier ? "Guardando..." : "Crear distribuidor"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {priceProduct && (
        <QuickPriceModal
          product={priceProduct}
          onClose={() => setPriceProduct(null)}
          onSaved={() => {
            setPriceProduct(null);
            refresh();
          }}
        />
      )}

      {stockProduct && (
        <StockOperationModal
          product={stockProduct}
          onClose={() => setStockProduct(null)}
          onSaved={() => {
            setStockProduct(null);
            refresh();
          }}
        />
      )}

      {relationsProductId && (
        <ProductRelationsModal
          productId={relationsProductId}
          isAdmin
          onClose={() => setRelationsProductId(null)}
          onChanged={refresh}
        />
      )}
    </div>
  );
}
