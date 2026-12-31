"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Building2, Pencil, Plus, Shield, UserCheck, UserX, X } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { apiFetch, ApiError } from "@/lib/api-client";
import { formatDateTime } from "@/lib/formatters";
import type { ManagedUser, UserRole } from "@/types/api";

export default function UsuariosPage() {
  const { isAdmin, user: currentUser, businesses, activeBusiness } = useAuth();
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [filterBusinessId, setFilterBusinessId] = useState(() =>
    typeof window !== "undefined"
      ? (new URLSearchParams(window.location.search).get("businessId") ?? "")
      : "",
  );
  const [loading, setLoading] = useState(true);

  const [modalUser, setModalUser] = useState<ManagedUser | null | undefined>(
    undefined,
  );
  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [fullName, setFullName] = useState("");
  const [role, setRole] = useState<UserRole>("VENDEDOR");
  const [businessId, setBusinessId] = useState("");
  const [password, setPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadUsers = useCallback(async (bizFilter: string) => {
    setLoading(true);
    try {
      const qs = bizFilter ? `?businessId=${encodeURIComponent(bizFilter)}` : "";
      const data = await apiFetch<ManagedUser[]>(`/users${qs}`);
      setUsers(data);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isAdmin) return;
    void loadUsers(filterBusinessId);
  }, [isAdmin, filterBusinessId, loadUsers]);

  if (!isAdmin) {
    return (
      <div className="mx-auto max-w-2xl rounded-xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-800">
        La gestión de usuarios está restringida al rol <strong>ADMIN</strong>.
      </div>
    );
  }

  const openModal = (u: ManagedUser | null) => {
    setModalUser(u);
    setEmail(u?.email ?? "");
    setUsername(u?.username ?? "");
    setFullName(u?.fullName ?? "");
    setRole(u?.role ?? "VENDEDOR");
    setBusinessId(
      u
        ? (u.businessId ?? "")
        : (filterBusinessId || activeBusiness?.id || businesses[0]?.id || ""),
    );
    setPassword("");
    setError(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const normalizedBusinessId =
        role === "ADMIN" ? businessId || null : businessId || null;

      if (modalUser) {
        const body: Record<string, unknown> = {
          fullName,
          role,
          businessId: normalizedBusinessId,
        };
        if (password.trim()) body.password = password;
        await apiFetch(`/users/${modalUser.id}`, {
          method: "PATCH",
          body: JSON.stringify(body),
        });
      } else {
        await apiFetch("/users", {
          method: "POST",
          body: JSON.stringify({
            email,
            username,
            fullName,
            role,
            businessId: normalizedBusinessId,
            password,
          }),
        });
      }
      setModalUser(undefined);
      await loadUsers(filterBusinessId);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "No se pudo guardar el usuario",
      );
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (target: ManagedUser) => {
    await apiFetch(`/users/${target.id}`, {
      method: "PATCH",
      body: JSON.stringify({ isActive: !target.isActive }),
    });
    await loadUsers(filterBusinessId);
  };

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">
            Usuarios y Vendedores por Comercio
          </h1>
          <p className="text-sm text-zinc-500">
            Administrá los accesos de dueños (<code>ADMIN</code>) y operadores de
            mostrador (<code>VENDEDOR</code>) asignados a cada comercio.
          </p>
        </div>

        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <select
            aria-label="Filtrar usuarios por comercio"
            value={filterBusinessId}
            onChange={(e) => setFilterBusinessId(e.target.value)}
            className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs font-bold text-zinc-900 sm:w-auto"
          >
            <option value="">Todos los comercios</option>
            {businesses.map((biz) => (
              <option key={biz.id} value={biz.id}>
                {biz.name} ({biz.code})
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => openModal(null)}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800 sm:w-auto"
          >
            <Plus className="h-4 w-4" />
            Nuevo usuario
          </button>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white">
        {/* Vista tarjetas en móvil */}
        <div className="md:hidden">
          {loading ? (
            <p className="p-6 text-center text-sm text-zinc-500">
              Cargando usuarios...
            </p>
          ) : (
            <div className="divide-y divide-zinc-200">
              {users.map((u) => {
                const isSelf = u.id === currentUser?.id;
                return (
                  <div key={u.id} className="space-y-2 p-3.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-semibold text-zinc-900">
                          {u.fullName}
                          {isSelf && (
                            <span className="ml-1.5 rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] text-zinc-500">
                              Vos
                            </span>
                          )}
                        </p>
                        <p className="font-mono text-xs text-zinc-600">
                          @{u.username}
                        </p>
                        <p className="truncate text-xs text-zinc-500">
                          {u.email}
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${
                            u.role === "ADMIN"
                              ? "bg-zinc-900 text-white"
                              : "bg-zinc-100 text-zinc-700"
                          }`}
                        >
                          <Shield className="h-3 w-3" />
                          {u.role}
                        </span>
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${
                            u.isActive
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-red-100 text-red-700"
                          }`}
                        >
                          {u.isActive ? "Activo" : "Inactivo"}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                      {u.business ? (
                        <span className="inline-flex items-center gap-1 rounded-lg border border-zinc-300 bg-zinc-50 px-2 py-0.5 font-bold text-zinc-900">
                          <Building2 className="h-3 w-3 text-zinc-600" />
                          {u.business.name}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-lg bg-amber-100 px-2 py-0.5 font-bold text-amber-950">
                          Todos (Global)
                        </span>
                      )}

                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openModal(u)}
                          className="inline-flex items-center gap-1 rounded-lg border border-zinc-300 px-2.5 py-1 text-xs font-semibold text-zinc-700 hover:bg-zinc-100"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          Editar
                        </button>
                        {!isSelf && (
                          <button
                            type="button"
                            onClick={() => void toggleActive(u)}
                            className={`rounded-lg border p-1.5 ${
                              u.isActive
                                ? "border-red-200 text-red-600 hover:bg-red-50"
                                : "border-emerald-200 text-emerald-700 hover:bg-emerald-50"
                            }`}
                          >
                            {u.isActive ? (
                              <UserX className="h-4 w-4" />
                            ) : (
                              <UserCheck className="h-4 w-4" />
                            )}
                          </button>
                        )}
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
              <th className="px-4 py-3">Operador</th>
              <th className="px-4 py-3">Usuario / Email</th>
              <th className="px-4 py-3">Comercio</th>
              <th className="px-4 py-3">Rol</th>
              <th className="px-4 py-3">Estado</th>
              <th className="px-4 py-3">Alta</th>
              <th className="px-4 py-3 text-right">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {loading ? (
              <tr>
                <td colSpan={7} className="p-8 text-center text-zinc-500">
                  Cargando usuarios...
                </td>
              </tr>
            ) : (
              users.map((u) => {
                const isSelf = u.id === currentUser?.id;
                return (
                  <tr key={u.id} className="hover:bg-zinc-50">
                    <td className="px-4 py-3 font-medium text-zinc-900">
                      {u.fullName}
                      {isSelf && (
                        <span className="ml-2 rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] text-zinc-500">
                          Vos
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-zinc-600">
                      <p className="font-mono font-semibold text-zinc-800">
                        @{u.username}
                      </p>
                      <p>{u.email}</p>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {u.business ? (
                        <span className="inline-flex items-center gap-1 rounded-lg border border-zinc-300 bg-zinc-50 px-2.5 py-1 font-bold text-zinc-900">
                          <Building2 className="h-3.5 w-3.5 text-zinc-600" />
                          {u.business.name}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-lg bg-amber-100 px-2.5 py-1 font-bold text-amber-950">
                          Todos (Global)
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                          u.role === "ADMIN"
                            ? "bg-zinc-900 text-white"
                            : "bg-zinc-100 text-zinc-700"
                        }`}
                      >
                        <Shield className="h-3 w-3" />
                        {u.role}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${
                          u.isActive
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-red-100 text-red-700"
                        }`}
                      >
                        {u.isActive ? "Activo" : "Inactivo"}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-zinc-500">
                      {formatDateTime(u.createdAt)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          title="Editar usuario"
                          onClick={() => openModal(u)}
                          className="rounded-lg p-1.5 text-zinc-600 hover:bg-zinc-100"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        {!isSelf && (
                          <button
                            type="button"
                            title={
                              u.isActive
                                ? "Desactivar acceso"
                                : "Reactivar acceso"
                            }
                            onClick={() => void toggleActive(u)}
                            className={`rounded-lg p-1.5 ${
                              u.isActive
                                ? "text-red-600 hover:bg-red-50"
                                : "text-emerald-700 hover:bg-emerald-50"
                            }`}
                          >
                            {u.isActive ? (
                              <UserX className="h-4 w-4" />
                            ) : (
                              <UserCheck className="h-4 w-4" />
                            )}
                          </button>
                        )}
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

      {modalUser !== undefined && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-3 sm:p-4">
          <div className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-2xl border border-zinc-200 bg-white p-4 shadow-xl sm:p-6">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-semibold text-zinc-900">
                {modalUser ? "Editar usuario" : "Nuevo usuario"}
              </h2>
              <button
                type="button"
                onClick={() => setModalUser(undefined)}
                className="rounded-lg p-1 text-zinc-500 hover:bg-zinc-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-700">
                  Nombre completo *
                </label>
                <input
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                />
              </div>

              {!modalUser && (
                <>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-zinc-700">
                      Nombre de usuario *
                    </label>
                    <input
                      required
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="caja2"
                      className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-zinc-700">
                      Email *
                    </label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="caja2@cajaclara.local"
                      className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                    />
                  </div>
                </>
              )}

              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-700">
                  Rol
                </label>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as UserRole)}
                  className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="VENDEDOR">VENDEDOR (Mostrador / POS)</option>
                  <option value="ADMIN">ADMIN (Acceso total multi-comercio)</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-700">
                  Comercio asignado {role === "VENDEDOR" ? "*" : "(opcional)"}
                </label>
                <select
                  required={role === "VENDEDOR"}
                  value={businessId}
                  onChange={(e) => setBusinessId(e.target.value)}
                  className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm"
                >
                  {role === "ADMIN" && (
                    <option value="">Acceso global a todos los comercios</option>
                  )}
                  {businesses.map((biz) => (
                    <option key={biz.id} value={biz.id}>
                      {biz.name} ({biz.code})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-700">
                  {modalUser
                    ? "Nueva contraseña (dejar vacío para mantener)"
                    : "Contraseña * (mín. 6 caracteres)"}
                </label>
                <input
                  type="password"
                  required={!modalUser}
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                />
              </div>

              {error && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {error}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalUser(undefined)}
                  className="rounded-lg border border-zinc-300 px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
                >
                  {saving ? "Guardando..." : "Guardar"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
