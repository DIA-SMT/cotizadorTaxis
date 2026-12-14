"use client";

import { ArrowRight, Eye, EyeOff, Loader2, Lock, Mail } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";

/** A dónde ir después de ingresar: solo rutas internas del panel (evita redirecciones a otros sitios). */
function destino(): string {
  const v = new URLSearchParams(window.location.search).get("volver") ?? "";
  return /^\/panel(\/[\w\-/]*)?(\?[\w\-=&%.]*)?$/.test(v) ? v : "/panel";
}

export default function Acceso() {
  const [mail, setMail] = useState("");
  const [clave, setClave] = useState("");
  const [ver, setVer] = useState(false);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState("");

  const ingresar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cargando) return;
    setCargando(true);
    setError("");
    try {
      const r = await fetch("/api/sesion", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ mail, clave }) });
      if (r.ok) return window.location.assign(destino());
      const j = (await r.json().catch(() => ({}))) as { mensaje?: string };
      setError(j.mensaje ?? "No pudimos iniciar la sesión.");
    } catch {
      setError("No pudimos conectar con el servidor. Probá de nuevo.");
    }
    setCargando(false);
  };

  const campo = "flex items-center gap-3 rounded-2xl border border-borde bg-white px-3.5 py-3 transition focus-within:border-azul focus-within:ring-4 focus-within:ring-azul/10";

  return (
    <main className="grid min-h-dvh bg-noche lg:grid-cols-[1.1fr_1fr]">
      {/* Lado de marca */}
      <section className="relative hidden overflow-hidden p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div aria-hidden className="absolute -right-40 -top-40 size-[520px] rounded-full bg-azul/25 blur-3xl" />
        <div aria-hidden className="absolute -bottom-52 -left-32 size-[460px] rounded-full bg-celeste/15 blur-3xl" />
        <div className="relative flex items-center gap-3">
          <Image src="/marca/isotipo-smt-blanco.png" alt="" width={34} height={34} />
          <p className="leading-tight">
            <span className="block text-lg font-semibold">
              Taxi <span className="text-amarillo">SMT</span>
            </span>
            <span className="block text-[10px] font-medium uppercase tracking-[0.2em] text-white/55">Municipalidad de San Miguel de Tucumán</span>
          </p>
        </div>
        <div className="relative">
          <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-amarillo">Panel de demanda</p>
          <h1 className="mt-3 max-w-lg text-5xl font-bold leading-[1.05] tracking-tight">
            Dónde y cuándo
            <br />
            la ciudad <em className="text-amarillo">pide taxi</em>.
          </h1>
          <p className="mt-5 max-w-md text-base leading-relaxed text-white/70">Mapa de calor de consultas, corredores más pedidos, puntos QR en la vía pública y reportes de cobro, en un solo lugar.</p>
        </div>
        <p className="relative text-xs text-white/45">Movilidad Urbana · Dirección de Inteligencia Artificial</p>
      </section>

      {/* Formulario */}
      <section className="flex items-center justify-center bg-crema p-5 lg:rounded-l-[40px]">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-2.5 lg:hidden">
            <span className="grid size-10 place-items-center rounded-full bg-white shadow-sm">
              <Image src="/marca/isotipo-smt.png" alt="" width={26} height={26} />
            </span>
            <p className="text-base font-semibold text-noche">
              Taxi <span className="text-azul-fuerte">SMT</span>
            </p>
          </div>

          <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-azul-fuerte">Acceso para personal municipal</p>
          <h2 className="mt-1.5 text-3xl font-bold tracking-tight text-noche">Ingresá al panel</h2>
          <p className="mt-2 text-sm text-tinta-2">Usá el mail y la contraseña que te asignó la Dirección.</p>

          <form onSubmit={ingresar} className="mt-7 space-y-3" noValidate>
            <label className={campo}>
              <Mail className="size-4 shrink-0 text-tinta-3" />
              <span className="min-w-0 flex-1">
                <span className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-tinta-3">Mail</span>
                <input type="email" name="mail" autoComplete="username" required autoFocus value={mail} onChange={(e) => setMail(e.target.value)} placeholder="nombre@smt.gob.ar" className="w-full bg-transparent text-[15px] font-medium text-tinta outline-none placeholder:font-normal placeholder:text-tinta-3/70" />
              </span>
            </label>
            <label className={campo}>
              <Lock className="size-4 shrink-0 text-tinta-3" />
              <span className="min-w-0 flex-1">
                <span className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-tinta-3">Contraseña</span>
                <input type={ver ? "text" : "password"} name="clave" autoComplete="current-password" required value={clave} onChange={(e) => setClave(e.target.value)} placeholder="••••••" className="w-full bg-transparent text-[15px] font-medium text-tinta outline-none placeholder:font-normal placeholder:text-tinta-3/70" />
              </span>
              <button type="button" onClick={() => setVer((v) => !v)} aria-label={ver ? "Ocultar contraseña" : "Mostrar contraseña"} className="grid size-8 shrink-0 place-items-center rounded-full text-tinta-3 hover:bg-crema-2">
                {ver ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </label>

            {error && (
              <p role="alert" className="aparecer rounded-2xl border border-[#d42d20]/25 bg-[#d42d20]/8 px-3.5 py-2.5 text-sm text-[#8f1d14]">
                {error}
              </p>
            )}

            <button type="submit" disabled={cargando || !mail || !clave} className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-noche px-4 py-3.5 text-sm font-semibold text-white transition hover:bg-noche-2 disabled:opacity-40">
              {cargando ? <Loader2 className="size-4 animate-spin" /> : null}
              Ingresar
              {!cargando && <ArrowRight className="size-4 text-amarillo" />}
            </button>
          </form>

          <Link href="/" className="mt-6 inline-block text-sm font-medium text-azul-fuerte hover:underline">
            ← Ir al cotizador público
          </Link>
        </div>
      </section>
    </main>
  );
}
