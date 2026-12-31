"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { Lock, Store, UserPlus } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { ApiError } from "@/lib/api-client";

export default function LoginPage() {
  const { login } = useAuth();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await login(identifier, password);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError(
          "No se pudo conectar con la API. Verificá que el backend y PostgreSQL estén activos.",
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-dvh items-center justify-center bg-slate-200 p-4 sm:p-6">
      <div className="w-full max-w-md space-y-4">
        <div className="w-full rounded-2xl border-2 border-slate-500 bg-white p-5 shadow-lg sm:p-8">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-950 text-amber-400">
            <Store className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-xl font-extrabold text-zinc-950">CajaClara</h1>
            <p className="text-xs font-medium text-zinc-600">
              Gestión Comercial, POS y ARCA
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="identifier"
              className="mb-1 block text-xs font-medium text-zinc-700"
            >
              Usuario o email
            </label>
            <input
              id="identifier"
              type="text"
              autoFocus
              required
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="Ingresá tu usuario o email"
              className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-black placeholder:text-zinc-400 outline-none focus:border-zinc-900 focus:ring-2 focus:ring-zinc-900/10"
            />
          </div>

          <div>
            <label
              htmlFor="password"
              className="mb-1 block text-xs font-medium text-zinc-700"
            >
              Contraseña
            </label>
            <input
              id="password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-black placeholder:text-zinc-400 outline-none focus:border-zinc-900 focus:ring-2 focus:ring-zinc-900/10"
            />
          </div>

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-zinc-800 disabled:opacity-50"
          >
            <Lock className="h-4 w-4" />
            {submitting ? "Ingresando..." : "Ingresar"}
          </button>
        </form>

        <div className="mt-5 rounded-lg bg-zinc-50 p-3 text-xs text-zinc-500">
          <p className="font-medium text-zinc-700">Accesos iniciales (seed):</p>
          <p className="mt-1 font-mono">admin / admin1234</p>
          <p className="font-mono">vendedor / vendedor1234</p>
        </div>
        </div>

        <div className="rounded-2xl border-2 border-slate-500 bg-white p-4 text-center shadow-md sm:p-5">
          <p className="mb-2.5 text-sm font-semibold text-zinc-700">
            ¿Todavía no tenés cuenta?
          </p>
          <Link
            href="/registro"
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl border-2 border-amber-500 bg-amber-400 px-4 py-2.5 text-sm font-extrabold text-slate-950 shadow-sm transition hover:bg-amber-300"
          >
            <UserPlus className="h-4 w-4" />
            Registrarse
          </Link>
        </div>
      </div>
    </div>
  );
}
