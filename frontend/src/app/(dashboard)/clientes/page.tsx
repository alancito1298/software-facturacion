"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Building2,
  Pencil,
  Plus,
  Search,
  Wallet,
  X,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { apiFetch, ApiError } from "@/lib/api-client";
import { formatARS, formatCuit } from "@/lib/formatters";
import type {
  ArcaTaxpayerInfo,
  Customer,
  DocIdentityType,
  IvaCondition,
  PaginatedResponse,
} from "@/types/api";

const IVA_LABELS: Record<IvaCondition, string> = {
  RESPONSABLE_INSCRIPTO: "Resp. Inscripto",
  MONOTRIBUTISTA: "Monotributista",
  EXENTO: "Exento",
  CONSUMIDOR_FINAL: "Consumidor Final",
};

export default function ClientesPage() {
  const { isAdmin, switchBusiness } = useAuth();
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [search, setSearch] = useState("");
  const [withDebt, setWithDebt] = useState(false);
  const [allBusinesses, setAllBusinesses] = useState(false);
  const [loading, setLoading] = useState(true);

  const [modalCustomer, setModalCustomer] = useState<
    Customer | null | undefined
  >(undefined);
  const [businessName, setBusinessName] = useState("");
  const [docType, setDocType] = useState<DocIdentityType>("CUIT");
  const [docNumber, setDocNumber] = useState("");
  const [ivaCondition, setIvaCondition] = useState<IvaCondition>(
    "CONSUMIDOR_FINAL",
  );
  const [fiscalAddress, setFiscalAddress] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [creditLimit, setCreditLimit] = useState("");
  const [padronLoading, setPadronLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadCustomers = useCallback(
    async (q: string, onlyDebt: boolean, showAllBiz: boolean) => {
      setLoading(true);
      try {
        const params = new URLSearchParams({ limit: "50" });
        if (q.trim()) params.set("q", q.trim());
        if (onlyDebt) params.set("withDebt", "true");
        if (showAllBiz && isAdmin) params.set("allBusinesses", "true");
        const res = await apiFetch<PaginatedResponse<Customer>>(
          `/customers?${params.toString()}`,
        );
        setCustomers(res.data);
      } finally {
        setLoading(false);
      }
    },
    [isAdmin],
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadCustomers(search, withDebt, allBusinesses);
    }, 200);
    return () => clearTimeout(timer);
  }, [search, withDebt, allBusinesses, loadCustomers]);

  const openModal = (customer: Customer | null) => {
    setModalCustomer(customer);
    setBusinessName(customer?.businessName ?? "");
    setDocType(customer?.docType ?? "CUIT");
    setDocNumber(customer?.docNumber ?? "");
    setIvaCondition(customer?.ivaCondition ?? "CONSUMIDOR_FINAL");
    setFiscalAddress(customer?.fiscalAddress ?? "");
    setPhone(customer?.phone ?? "");
    setEmail(customer?.email ?? "");
    setCreditLimit(
      customer?.creditLimit !== null && customer?.creditLimit !== undefined
        ? String(Number(customer.creditLimit))
        : "",
    );
    setError(null);
  };

  const handlePadronLookup = async () => {
    const digits = docNumber.replace(/\D/g, "");
    if (digits.length !== 11) {
      setError("Ingresá un CUIT de 11 dígitos para consultar en Padrón ARCA.");
      return;
    }
    setPadronLoading(true);
    setError(null);
    try {
      const info = await apiFetch<ArcaTaxpayerInfo>(`/arca/padron/${digits}`);
      setBusinessName(info.businessName);
      setDocType("CUIT");
      setDocNumber(info.cuit);
      setIvaCondition(info.ivaCondition);
      setFiscalAddress(info.fiscalAddress);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "No se pudo consultar el Padrón ARCA.",
      );
    } finally {
      setPadronLoading(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const payload: Record<string, unknown> = {
        businessName,
        docType,
        docNumber:
          docType === "SIN_IDENTIFICAR"
            ? undefined
            : docNumber.replace(/\D/g, ""),
        ivaCondition,
        fiscalAddress: fiscalAddress.trim() || undefined,
        phone: phone.trim() || undefined,
        email: email.trim() || undefined,
      };
      if (isAdmin) {
        payload.creditLimit =
          creditLimit.trim() === "" ? null : Number(creditLimit);
      }

      if (modalCustomer) {
        await apiFetch(`/customers/${modalCustomer.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
      } else {
        await apiFetch("/customers", {
          method: "POST",
          body: JSON.stringify(payload),
        });
      }
      setModalCustomer(undefined);
      void loadCustomers(search, withDebt, allBusinesses);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Error guardando cliente",
      );
    } finally {
      setSaving(false);
    }
  };

  const totalCustomersCount = customers.filter((c) => !c.isGenericFinal).length;
  const debtorsCount = customers.filter(
    (c) => Number(c.currentBalance) > 0,
  ).length;
  const totalDebt = customers.reduce(
    (sum, c) =>
      Number(c.currentBalance) > 0 ? sum + Number(c.currentBalance) : sum,
    0,
  );

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">
            Clientes y Cuentas Corrientes
          </h1>
          <p className="text-sm text-zinc-500">
            Autocompletado por CUIT con Padrón ARCA, control de saldos y recibos de pago.
          </p>
        </div>

        <button
          type="button"
          onClick={() => openModal(null)}
          className="inline-flex items-center gap-2 rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800"
        >
          <Plus className="h-4 w-4" />
          Nuevo cliente
        </button>
      </div>

      {/* Resumen de Clientes y Cuentas Corrientes */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-zinc-200 bg-white p-4">
          <p className="text-xs font-bold uppercase text-zinc-600">
            Clientes registrados
          </p>
          <p className="mt-1.5 text-2xl font-extrabold text-zinc-950">
            {totalCustomersCount}
          </p>
        </div>
        <div className="rounded-xl border border-zinc-200 bg-white p-4">
          <p className="text-xs font-bold uppercase text-zinc-600">
            Con saldo deudor
          </p>
          <p className="mt-1.5 text-2xl font-extrabold text-amber-800">
            {debtorsCount}
          </p>
        </div>
        <div className="rounded-xl border border-zinc-200 bg-white p-4">
          <p className="text-xs font-bold uppercase text-zinc-600">
            Total a cobrar (Cta. Cte.)
          </p>
          <p className="mt-1.5 text-2xl font-extrabold text-red-700">
            {formatARS(totalDebt)}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2.5 rounded-xl border border-zinc-200 bg-white p-3 sm:gap-3">
        <div className="relative w-full min-w-0 sm:min-w-[240px] sm:flex-1">
          <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-zinc-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por razón social, CUIT o DNI..."
            className="w-full rounded-lg border border-zinc-300 py-2 pr-3 pl-9 text-sm outline-none focus:border-zinc-900"
          />
        </div>
        <button
          type="button"
          onClick={() => setWithDebt((prev) => !prev)}
          className={`inline-flex w-full items-center justify-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition sm:w-auto ${
            withDebt
              ? "border-red-500 bg-red-50 text-red-700"
              : "border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-50"
          }`}
        >
          <Wallet className="h-3.5 w-3.5" />
          Solo con saldo deudor
        </button>

        {isAdmin && (
          <button
            type="button"
            onClick={() => setAllBusinesses((prev) => !prev)}
            className={`inline-flex w-full items-center justify-center gap-2 rounded-lg border px-3 py-2 text-xs font-bold transition sm:w-auto ${
              allBusinesses
                ? "border-slate-900 bg-slate-900 text-amber-300"
                : "border-zinc-300 bg-white text-zinc-800 hover:bg-zinc-50"
            }`}
          >
            <Building2 className="h-3.5 w-3.5" />
            {allBusinesses
              ? "Viendo todos los comercios"
              : "Ver todos los comercios"}
          </button>
        )}
      </div>

      <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white">
        {/* Vista tarjetas en móvil */}
        <div className="md:hidden">
          {loading ? (
            <p className="p-6 text-center text-sm text-zinc-500">
              Cargando clientes...
            </p>
          ) : customers.length === 0 ? (
            <p className="p-6 text-center text-sm text-zinc-500">
              No se encontraron clientes.
            </p>
          ) : (
            <div className="divide-y divide-zinc-200">
              {customers.map((c) => {
                const balance = Number(c.currentBalance);
                return (
                  <div key={c.id} className="space-y-2.5 p-3.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="font-semibold text-zinc-900">
                            {c.businessName}
                          </p>
                          {allBusinesses && c.business && (
                            <span className="inline-flex items-center gap-1 rounded bg-slate-900 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                              <Building2 className="h-3 w-3" />
                              {c.business.name}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-zinc-500">
                          {c.fiscalAddress ?? "Sin domicilio cargado"}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 text-sm font-extrabold ${
                          balance > 0 ? "text-red-600" : "text-emerald-700"
                        }`}
                      >
                        {formatARS(balance)}
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-zinc-600">
                      <span className="font-mono">
                        {c.docType === "SIN_IDENTIFICAR"
                          ? "Sin identificar"
                          : `${c.docType} ${
                              c.docType === "CUIT" || c.docType === "CUIL"
                                ? formatCuit(c.docNumber)
                                : (c.docNumber ?? "")
                            }`}
                      </span>
                      <span>· {IVA_LABELS[c.ivaCondition]}</span>
                      <span>
                        · Límite:{" "}
                        {c.creditLimit !== null
                          ? formatARS(c.creditLimit)
                          : "Sin límite"}
                      </span>
                    </div>

                    <div className="flex items-center justify-end gap-2 pt-1">
                      {!c.isGenericFinal && (
                        <Link
                          href={`/clientes/${c.id}`}
                          onClick={() => {
                            if (isAdmin && c.businessId) {
                              switchBusiness(c.businessId);
                            }
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-800 hover:bg-zinc-100"
                        >
                          Cta. Cte.
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                      )}
                      <button
                        type="button"
                        onClick={() => openModal(c)}
                        className="inline-flex items-center gap-1 rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-100"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        Editar
                      </button>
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
              <th className="px-4 py-3">Cliente</th>
              <th className="px-4 py-3">Documento</th>
              <th className="px-4 py-3">Condición IVA</th>
              <th className="px-4 py-3 text-right">Límite crédito</th>
              <th className="px-4 py-3 text-right">Saldo Cta. Cte.</th>
              <th className="px-4 py-3 text-right">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {loading ? (
              <tr>
                <td colSpan={6} className="p-8 text-center text-zinc-500">
                  Cargando clientes...
                </td>
              </tr>
            ) : customers.length === 0 ? (
              <tr>
                <td colSpan={6} className="p-8 text-center text-zinc-500">
                  No se encontraron clientes.
                </td>
              </tr>
            ) : (
              customers.map((c) => {
                const balance = Number(c.currentBalance);
                return (
                  <tr key={c.id} className="hover:bg-zinc-50">
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-medium text-zinc-900">
                          {c.businessName}
                        </p>
                        {allBusinesses && c.business && (
                          <span className="inline-flex items-center gap-1 rounded bg-slate-900 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                            <Building2 className="h-3 w-3" />
                            {c.business.name}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-zinc-500">
                        {c.fiscalAddress ?? "Sin domicilio cargado"}
                      </p>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-zinc-600">
                      {c.docType === "SIN_IDENTIFICAR"
                        ? "Sin identificar"
                        : `${c.docType} ${
                            c.docType === "CUIT" || c.docType === "CUIL"
                              ? formatCuit(c.docNumber)
                              : (c.docNumber ?? "")
                          }`}
                    </td>
                    <td className="px-4 py-3 text-xs text-zinc-700">
                      {IVA_LABELS[c.ivaCondition]}
                    </td>
                    <td className="px-4 py-3 text-right text-xs text-zinc-600">
                      {c.creditLimit !== null
                        ? formatARS(c.creditLimit)
                        : "Sin límite"}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold">
                      <span
                        className={
                          balance > 0 ? "text-red-600" : "text-emerald-700"
                        }
                      >
                        {formatARS(balance)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        {!c.isGenericFinal && (
                          <Link
                            href={`/clientes/${c.id}`}
                            onClick={() => {
                              if (isAdmin && c.businessId) {
                                switchBusiness(c.businessId);
                              }
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-100"
                          >
                            Cta. Cte.
                            <ArrowRight className="h-3 w-3" />
                          </Link>
                        )}
                        <button
                          type="button"
                          onClick={() => openModal(c)}
                          className="rounded-lg p-1.5 text-zinc-600 hover:bg-zinc-100"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
        </div>
      </div>

      {modalCustomer !== undefined && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-3 sm:p-4">
          <div className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-2xl border border-zinc-200 bg-white p-4 shadow-xl sm:p-6">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-semibold text-zinc-900">
                {modalCustomer ? "Editar cliente" : "Nuevo cliente"}
              </h2>
              <button
                type="button"
                onClick={() => setModalCustomer(undefined)}
                className="rounded-lg p-1 text-zinc-500 hover:bg-zinc-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3">
              <div className="grid gap-2 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-700">
                    Tipo Doc.
                  </label>
                  <select
                    value={docType}
                    onChange={(e) =>
                      setDocType(e.target.value as DocIdentityType)
                    }
                    className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="CUIT">CUIT</option>
                    <option value="CUIL">CUIL</option>
                    <option value="DNI">DNI</option>
                    <option value="SIN_IDENTIFICAR">Sin identificar</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-zinc-700">
                    Número (sin guiones)
                  </label>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <input
                      disabled={docType === "SIN_IDENTIFICAR"}
                      value={docNumber}
                      onChange={(e) => setDocNumber(e.target.value)}
                      placeholder="20111111112"
                      className="min-w-0 flex-1 rounded-lg border border-zinc-300 px-3 py-2 text-sm font-mono disabled:bg-zinc-100"
                    />
                    {docType === "CUIT" && (
                      <button
                        type="button"
                        disabled={padronLoading}
                        onClick={() => void handlePadronLookup()}
                        className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-zinc-300 bg-zinc-50 px-3 py-2 text-xs font-medium text-zinc-800 hover:bg-zinc-100 disabled:opacity-50"
                      >
                        <Building2 className="h-3.5 w-3.5" />
                        {padronLoading ? "Buscando..." : "Padrón ARCA"}
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-700">
                  Razón social / Nombre completo *
                </label>
                <input
                  required
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-700">
                    Condición frente al IVA *
                  </label>
                  <select
                    value={ivaCondition}
                    onChange={(e) =>
                      setIvaCondition(e.target.value as IvaCondition)
                    }
                    className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="CONSUMIDOR_FINAL">Consumidor Final</option>
                    <option value="RESPONSABLE_INSCRIPTO">
                      Responsable Inscripto
                    </option>
                    <option value="MONOTRIBUTISTA">Monotributista</option>
                    <option value="EXENTO">Exento</option>
                  </select>
                </div>

                {isAdmin && (
                  <div>
                    <label className="mb-1 block text-xs font-medium text-zinc-700">
                      Límite de crédito (ARS)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={creditLimit}
                      onChange={(e) => setCreditLimit(e.target.value)}
                      placeholder="Vacío = sin límite"
                      className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                    />
                  </div>
                )}
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-700">
                  Domicilio fiscal
                </label>
                <input
                  value={fiscalAddress}
                  onChange={(e) => setFiscalAddress(e.target.value)}
                  className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-700">
                    Teléfono
                  </label>
                  <input
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-700">
                    Email
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              {error && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {error}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalCustomer(undefined)}
                  className="rounded-lg border border-zinc-300 px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
                >
                  {saving ? "Guardando..." : "Guardar cliente"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
