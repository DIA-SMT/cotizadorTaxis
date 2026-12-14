"use client";

import { ArrowRight, ExternalLink, Loader2, LogOut, Plus, Printer, QrCode, Sparkles, X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { Coord, PuntoQR } from "@/lib/tipos";
import Mapa from "./Mapa";

type Resumen = {
  hayDemo: boolean;
  kpis: { cotizaciones: number; escaneos: number; conversionQR: number; precioPromedio: number; distanciaPromedioM: number };
  porHora: { hora: number; cotizaciones: number; escaneos: number }[];
  corredores: { origen: string; destino: string; consultas: number; precioPromedio: number }[];
  canales: Record<string, number>;
  puntosQR: (PuntoQR & { escaneos: number; cotizaciones: number })[];
  puntos: GeoJSON.FeatureCollection;
};

type Reportes = {
  total: number;
  hayDemo: boolean;
  excesoPromedio: number;
  licencias: { licencia: string; reportes: number; excesoPromedio: number }[];
  recientes: { id: number; licencia: string; origen: string | null; destino: string | null; cobrado: number; estimado: number; exceso: number; comentario: string | null }[];
  taxis: { licencia: string; patente: string; estado: string; reportes: number }[];
};

const pesos = (n: number) => new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 }).format(n);
const miles = (n: number) => n.toLocaleString("es-AR");

const CAPAS = [
  { id: "origen", etiqueta: "Dónde piden" },
  { id: "destino", etiqueta: "A dónde van" },
  { id: "escaneo", etiqueta: "Escaneos QR" },
] as const;
const FRANJAS = [
  { etiqueta: "Todo el día", desde: 0, hasta: 23 },
  { etiqueta: "Mañana", desde: 6, hasta: 11 },
  { etiqueta: "Siesta", desde: 12, hasta: 16 },
  { etiqueta: "Tarde", desde: 17, hasta: 21 },
  { etiqueta: "Noche", desde: 22, hasta: 5 },
];
const NOMBRE_CANAL: Record<string, string> = { web: "Web", qr: "QR", migue: "Migue", api: "API" };

function Tarjeta({ titulo, children, accion }: { titulo: string; children: React.ReactNode; accion?: React.ReactNode }) {
  return (
    <section className="rounded-3xl border border-white/8 bg-noche-2 p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-[11px] font-semibold uppercase tracking-[0.16em] text-niebla">{titulo}</h2>
        {accion}
      </div>
      {children}
    </section>
  );
}

function BarrasPorHora({ datos, desde, hasta }: { datos: Resumen["porHora"]; desde: number; hasta: number }) {
  const [sobre, setSobre] = useState<number | null>(null);
  const max = Math.max(1, ...datos.map((d) => d.cotizaciones));
  const enFranja = (h: number) => (desde <= hasta ? h >= desde && h <= hasta : h >= desde || h <= hasta);
  const d = sobre != null ? datos[sobre] : null;
  return (
    <div>
      <p className="mb-2 h-4 text-xs text-white/80">
        {d ? (
          <>
            <span className="font-mono font-bold">{String(d.hora).padStart(2, "0")} h</span> · {miles(d.cotizaciones)} consultas · {miles(d.escaneos)} escaneos
          </>
        ) : (
          <span className="text-niebla">Consultas de precio según la hora del viaje</span>
        )}
      </p>
      <div className="flex h-28 items-end gap-[2px]" role="img" aria-label="Consultas por hora del día" onMouseLeave={() => setSobre(null)}>
        {datos.map((x) => (
          <div key={x.hora} className="flex h-full flex-1 cursor-default items-end" onMouseEnter={() => setSobre(x.hora)}>
            <div
              className={`w-full rounded-t-[4px] transition-colors ${sobre === x.hora ? "bg-white" : enFranja(x.hora) ? "bg-celeste" : "bg-celeste/30"}`}
              style={{ height: `${Math.max(2, (x.cotizaciones / max) * 100)}%` }}
            />
          </div>
        ))}
      </div>
      <div className="mt-1.5 flex justify-between font-mono text-[10px] text-niebla">
        <span>0 h</span>
        <span>6</span>
        <span>12</span>
        <span>18</span>
        <span>23 h</span>
      </div>
      <table className="sr-only">
        <caption>Consultas por hora</caption>
        <tbody>
          {datos.map((x) => (
            <tr key={x.hora}>
              <th scope="row">{x.hora} h</th>
              <td>{x.cotizaciones}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function Panel() {
  const [capa, setCapa] = useState<(typeof CAPAS)[number]["id"]>("origen");
  const [franja, setFranja] = useState(0);
  const [dias, setDias] = useState(30);
  const [datos, setDatos] = useState<Resumen | null>(null);
  const [error, setError] = useState("");
  const [elegido, setElegido] = useState<string | null>(null);
  const [creando, setCreando] = useState(false);
  const [provisorio, setProvisorio] = useState<Coord | null>(null);
  const [nombre, setNombre] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [reportes, setReportes] = useState<Reportes | null>(null);
  const [usuario, setUsuario] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/sesion")
      .then((r) => r.json())
      .then((j: { usuario: string | null }) => setUsuario(j.usuario))
      .catch(() => {});
  }, []);

  const salir = async () => {
    await fetch("/api/sesion", { method: "DELETE" }).catch(() => {});
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- recarga completa a propósito
    window.location.href = "/acceso";
  };
  const [ia, setIa] = useState<{ estado: "inicial" | "cargando" | "listo" | "error"; hallazgos?: string[]; mensaje?: string }>({ estado: "inicial" });

  const consulta = `capa=${capa}&dias=${dias}&desde=${FRANJAS[franja].desde}&hasta=${FRANJAS[franja].hasta}`;

  const [version, setVersion] = useState(0);
  const recargar = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    let vivo = true;
    fetch(`/api/demanda?${consulta}`)
      .then((r) => {
        // Recarga completa a propósito: cambia la sesión y no debe quedar nada del panel en memoria.
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
        if (r.status === 401) window.location.href = "/acceso?volver=/panel";
        return r.ok ? r.json() : Promise.reject();
      })
      .then((j: Resumen) => {
        if (!vivo) return;
        setDatos(j);
        setError("");
      })
      .catch(() => vivo && setError("No pudimos cargar los datos de demanda."));
    return () => {
      vivo = false;
    };
  }, [consulta, version]);

  useEffect(() => {
    let vivo = true;
    fetch(`/api/reportes?dias=${dias}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j: Reportes | null) => vivo && setReportes(j))
      .catch(() => {});
    return () => {
      vivo = false;
    };
  }, [dias]);

  const marcas = useMemo(() => datos?.puntosQR.filter((p) => p.activo) ?? [], [datos]);
  const punto = datos?.puntosQR.find((p) => p.codigo === elegido) ?? null;
  const totalCanales = Object.values(datos?.canales ?? {}).reduce((a, b) => a + b, 0);

  const analizar = async () => {
    setIa({ estado: "cargando" });
    try {
      const r = await fetch(`/api/insights?${consulta}`, { method: "POST" });
      const j = await r.json();
      if (!r.ok) return setIa({ estado: "error", mensaje: j.mensaje });
      setIa({ estado: "listo", hallazgos: j.hallazgos });
    } catch {
      setIa({ estado: "error", mensaje: "No pudimos consultar a la IA." });
    }
  };

  const guardarPunto = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!provisorio || nombre.trim().length < 3) return;
    setGuardando(true);
    const r = await fetch("/api/qr", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ nombre, ...provisorio }) });
    setGuardando(false);
    if (!r.ok) return setError("No pudimos crear el punto QR.");
    const j = (await r.json()) as { punto: PuntoQR };
    setCreando(false);
    setProvisorio(null);
    setNombre("");
    recargar();
    setElegido(j.punto.codigo);
  };

  const pastilla = (activa: boolean) => `rounded-full px-3 py-1.5 text-xs font-semibold transition ${activa ? "bg-amarillo text-noche" : "bg-white/6 text-white/75 hover:bg-white/12"}`;

  return (
    <div className="tema-claro min-h-dvh bg-noche text-white">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/8 px-4 py-3 md:px-6">
        <div className="flex items-center gap-3">
          <Image src="/marca/isotipo-smt-blanco.png" alt="Municipalidad de San Miguel de Tucumán" width={30} height={30} />
          <div className="leading-tight">
            <p className="text-base font-semibold">
              tax<span className="text-amarillo">IA</span> <span className="font-normal text-niebla">· Panel de demanda</span>
            </p>
            <p className="text-[10px] font-medium uppercase tracking-[0.18em] text-niebla">Movilidad urbana</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {usuario && <span className="hidden text-xs text-niebla sm:inline">{usuario}</span>}
          <Link href="/" className="inline-flex items-center gap-1.5 rounded-full bg-white/8 px-3.5 py-1.5 text-xs font-semibold hover:bg-white/14">
            Ver cotizador <ExternalLink className="size-3.5" />
          </Link>
          {usuario && (
            <button type="button" onClick={salir} className="inline-flex items-center gap-1.5 rounded-full bg-white/8 px-3.5 py-1.5 text-xs font-semibold hover:bg-white/14">
              Salir <LogOut className="size-3.5" />
            </button>
          )}
        </div>
      </header>

      {datos?.hayDemo && (
        <p className="bg-amarillo px-4 py-1.5 text-center text-xs font-semibold text-noche">
          Estás viendo datos sintéticos de demostración. Se borran con <code className="font-mono">npm run seed -- --limpiar</code>.
        </p>
      )}
      {error && <p className="bg-[#d42d20] px-4 py-1.5 text-center text-xs font-semibold">{error}</p>}

      <div className="grid gap-4 p-4 md:p-6 xl:grid-cols-[minmax(0,1fr)_400px]">
        <div className="space-y-4">
          {/* Filtros: una sola fila sobre el mapa */}
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <div className="flex gap-1.5" role="group" aria-label="Capa del mapa">
              {CAPAS.map((c) => (
                <button key={c.id} type="button" onClick={() => setCapa(c.id)} aria-pressed={capa === c.id} className={pastilla(capa === c.id)}>
                  {c.etiqueta}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Franja horaria">
              {FRANJAS.map((f, i) => (
                <button key={f.etiqueta} type="button" onClick={() => setFranja(i)} aria-pressed={franja === i} className={pastilla(franja === i)}>
                  {f.etiqueta}
                </button>
              ))}
            </div>
            <div className="flex gap-1.5" role="group" aria-label="Período">
              {[7, 30, 90].map((d) => (
                <button key={d} type="button" onClick={() => setDias(d)} aria-pressed={dias === d} className={pastilla(dias === d)}>
                  {d} días
                </button>
              ))}
            </div>
          </div>

          <div className="relative h-[58dvh] min-h-[380px] overflow-hidden rounded-3xl border border-white/8 xl:h-[calc(100dvh-270px)]">
            <Mapa
              tema="oscuro"
              className="absolute inset-0"
              calor={datos?.puntos ?? null}
              marcasQR={marcas}
              provisorio={provisorio}
              cursor={creando ? "crosshair" : undefined}
              onClick={(c) => creando && setProvisorio(c)}
              onMarcaQR={(c) => {
                setElegido(c);
                setCreando(false);
              }}
            />

            <div className="pointer-events-none absolute bottom-3 left-3 rounded-2xl bg-noche/85 px-3 py-2 backdrop-blur">
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-niebla">{CAPAS.find((c) => c.id === capa)?.etiqueta}</p>
              <div className="mt-1.5 h-2 w-36 rounded-full" style={{ background: "linear-gradient(90deg,#0b3d91,#0066ff,#2eb1ff,#9ad9ff,#f2faff)" }} />
              <div className="mt-1 flex justify-between text-[10px] text-niebla">
                <span>menos</span>
                <span>más consultas</span>
              </div>
            </div>

            {/* Alta de un punto QR */}
            <div className="absolute left-3 top-3 w-[min(320px,calc(100%-70px))]">
              {!creando ? (
                <button type="button" onClick={() => { setCreando(true); setElegido(null); }} className="inline-flex items-center gap-1.5 rounded-full bg-amarillo px-3.5 py-2 text-xs font-semibold text-noche shadow-lg">
                  <Plus className="size-4" /> Nuevo punto QR
                </button>
              ) : (
                <form onSubmit={guardarPunto} className="space-y-2.5 rounded-2xl bg-noche/95 p-3.5 shadow-xl backdrop-blur">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-semibold">Nuevo punto QR</p>
                    <button type="button" aria-label="Cancelar" onClick={() => { setCreando(false); setProvisorio(null); }} className="text-niebla hover:text-white">
                      <X className="size-4" />
                    </button>
                  </div>
                  <p className="text-xs text-niebla">{provisorio ? "Ubicación marcada. Podés tocar de nuevo para corregirla." : "1. Tocá en el mapa dónde va a estar pegado el código."}</p>
                  <label className="block text-xs text-niebla">
                    2. Nombre del lugar
                    <input value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Ej.: Parada Plaza San Martín" maxLength={80} className="mt-1 w-full rounded-xl border border-white/12 bg-white/6 px-3 py-2 text-sm text-white outline-none placeholder:text-white/35 focus:border-celeste" />
                  </label>
                  <button type="submit" disabled={!provisorio || nombre.trim().length < 3 || guardando} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-amarillo px-3 py-2 text-sm font-semibold text-noche disabled:opacity-40">
                    {guardando && <Loader2 className="size-4 animate-spin" />} Crear y generar QR
                  </button>
                </form>
              )}
            </div>

            {punto && !creando && (
              <div className="aparecer absolute bottom-3 right-3 w-[min(300px,calc(100%-24px))] rounded-2xl bg-white p-4 text-tinta shadow-2xl">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-mono text-[10px] font-bold tracking-widest text-tinta-3">QR · {punto.codigo}</p>
                    <p className="truncate font-semibold">{punto.nombre}</p>
                  </div>
                  <button type="button" aria-label="Cerrar" onClick={() => setElegido(null)} className="text-tinta-3 hover:text-tinta">
                    <X className="size-4" />
                  </button>
                </div>
                <dl className="mt-3 grid grid-cols-2 gap-2 text-center">
                  <div className="rounded-xl bg-crema p-2">
                    <dd className="font-mono text-lg font-bold">{miles(punto.escaneos)}</dd>
                    <dt className="text-[10px] uppercase tracking-wider text-tinta-3">Escaneos</dt>
                  </div>
                  <div className="rounded-xl bg-crema p-2">
                    <dd className="font-mono text-lg font-bold">{miles(punto.cotizaciones)}</dd>
                    <dt className="text-[10px] uppercase tracking-wider text-tinta-3">Cotizaciones</dt>
                  </div>
                </dl>
                <div className="mt-3 flex gap-2">
                  <Link href={`/panel/qr/${punto.codigo}`} className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-noche px-3 py-2 text-xs font-semibold text-white">
                    <Printer className="size-3.5" /> Afiche
                  </Link>
                  <Link href={`/q/${punto.codigo}`} target="_blank" className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-borde px-3 py-2 text-xs font-semibold">
                    <QrCode className="size-3.5" /> Probar
                  </Link>
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {[
              { n: datos ? miles(datos.kpis.cotizaciones) : "—", t: "Consultas de precio" },
              { n: datos ? miles(datos.kpis.escaneos) : "—", t: "Escaneos de QR", s: datos ? `${datos.kpis.conversionQR} % termina cotizando` : "" },
              { n: datos ? pesos(datos.kpis.precioPromedio) : "—", t: "Viaje promedio" },
              { n: datos ? `${(datos.kpis.distanciaPromedioM / 1000).toLocaleString("es-AR", { maximumFractionDigits: 1 })} km` : "—", t: "Distancia promedio" },
            ].map((k) => (
              <div key={k.t} className="rounded-3xl border border-white/8 bg-noche-2 p-4">
                <p className="font-mono text-2xl font-bold tracking-tight">{k.n}</p>
                <p className="mt-0.5 text-xs text-niebla">{k.t}</p>
                {k.s && <p className="mt-0.5 text-[11px] text-white/60">{k.s}</p>}
              </div>
            ))}
          </div>
        </div>

        <aside className="space-y-4">
          <Tarjeta
            titulo="Lectura con IA"
            accion={
              <button type="button" onClick={analizar} disabled={ia.estado === "cargando" || !datos} className="inline-flex items-center gap-1.5 rounded-full bg-amarillo px-3 py-1 text-[11px] font-semibold text-noche disabled:opacity-50">
                {ia.estado === "cargando" ? <Loader2 className="size-3.5 animate-spin" /> : <Sparkles className="size-3.5" />}
                {ia.estado === "listo" ? "Volver a analizar" : "Analizar"}
              </button>
            }
          >
            {ia.estado === "inicial" && <p className="text-sm text-niebla">La IA lee el resumen del período elegido y propone dónde reforzar paradas, sumar códigos QR o coordinar con taxistas.</p>}
            {ia.estado === "cargando" && <p className="text-sm text-niebla">Leyendo los datos del período…</p>}
            {ia.estado === "error" && <p className="text-sm text-amarillo">{ia.mensaje}</p>}
            {ia.estado === "listo" && (
              <ul className="space-y-2.5">
                {ia.hallazgos?.map((h) => (
                  <li key={h} className="flex gap-2.5 text-sm leading-snug text-white/90">
                    <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-amarillo" />
                    {h}
                  </li>
                ))}
              </ul>
            )}
          </Tarjeta>

          <Tarjeta titulo="¿A qué hora se consulta?">{datos && <BarrasPorHora datos={datos.porHora} desde={FRANJAS[franja].desde} hasta={FRANJAS[franja].hasta} />}</Tarjeta>

          <Tarjeta titulo="Corredores más consultados">
            <ol className="space-y-2.5">
              {datos?.corredores.map((c) => (
                <li key={`${c.origen}-${c.destino}`}>
                  <div className="flex items-baseline justify-between gap-2 text-sm">
                    <span className="flex min-w-0 items-center gap-1.5">
                      <span className="truncate">{c.origen}</span>
                      <ArrowRight className="size-3 shrink-0 text-niebla" />
                      <span className="truncate">{c.destino}</span>
                    </span>
                    <span className="shrink-0 font-mono text-xs text-niebla">
                      {miles(c.consultas)} · {pesos(c.precioPromedio)}
                    </span>
                  </div>
                  <div className="mt-1 h-1 rounded-full bg-white/6">
                    <div className="h-1 rounded-full bg-celeste" style={{ width: `${(c.consultas / (datos.corredores[0]?.consultas || 1)) * 100}%` }} />
                  </div>
                </li>
              ))}
              {datos && datos.corredores.length === 0 && <li className="text-sm text-niebla">Todavía no hay consultas en este período.</li>}
            </ol>
            <p className="mt-3 text-[11px] text-niebla">Zonas aproximadas. Son consultas de precio, no viajes realizados.</p>
          </Tarjeta>

          <Tarjeta titulo="Puntos QR">
            <ul className="-mx-1.5 max-h-64 space-y-0.5 overflow-auto">
              {datos?.puntosQR.map((p) => (
                <li key={p.codigo}>
                  <button type="button" onClick={() => setElegido(p.codigo)} className={`flex w-full items-center justify-between gap-3 rounded-xl px-2.5 py-2 text-left text-sm hover:bg-white/6 ${elegido === p.codigo ? "bg-white/8" : ""}`}>
                    <span className="min-w-0 truncate">{p.nombre}</span>
                    <span className="shrink-0 font-mono text-xs text-niebla">{miles(p.escaneos)} esc.</span>
                  </button>
                </li>
              ))}
            </ul>
          </Tarjeta>

          <Tarjeta titulo="Reportes de cobro · QR en el taxi">
            {!reportes || reportes.total === 0 ? (
              <p className="text-sm text-niebla">Sin reportes en este período.</p>
            ) : (
              <>
                <p className="text-sm text-white/85">
                  <span className="font-mono text-2xl font-bold">{miles(reportes.total)}</span> reportes · en promedio <span className="font-mono font-bold">+{reportes.excesoPromedio} %</span> sobre lo estimado
                </p>
                <p className="mb-1.5 mt-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-niebla">Licencias con más reportes</p>
                <ul className="-mx-1.5 space-y-0.5">
                  {reportes.licencias.map((l) => (
                    <li key={l.licencia}>
                      <Link href={`/panel/taxi/${l.licencia}`} className="flex items-center justify-between gap-3 rounded-xl px-2.5 py-1.5 text-sm hover:bg-white/6">
                        <span className="font-mono">N.º {l.licencia}</span>
                        <span className="font-mono text-xs text-niebla">
                          {l.reportes} rep. · +{l.excesoPromedio} %
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
                <p className="mb-1.5 mt-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-niebla">Últimos</p>
                <ul className="space-y-2">
                  {reportes.recientes.slice(0, 4).map((r) => (
                    <li key={r.id} className="text-xs leading-snug text-white/80">
                      <span className="font-mono text-niebla">N.º {r.licencia}</span> · {r.origen} → {r.destino}: cobró <span className="font-mono">{pesos(r.cobrado)}</span> (estimado {pesos(r.estimado)})
                      {r.comentario && <span className="block text-niebla">«{r.comentario}»</span>}
                    </li>
                  ))}
                </ul>
                <p className="mt-3 text-[11px] text-niebla">Reportes anónimos sin verificar: sirven para orientar controles, no prueban una infracción.</p>
              </>
            )}
            {reportes && reportes.taxis.length > 0 && (
              <p className="mt-3 text-xs text-niebla">
                Calcos QR para imprimir:{" "}
                {reportes.taxis.slice(0, 5).map((t) => (
                  <Link key={t.licencia} href={`/panel/taxi/${t.licencia}`} className="mr-2 font-mono text-celeste hover:underline">
                    {t.licencia}
                  </Link>
                ))}
              </p>
            )}
          </Tarjeta>

          <Tarjeta titulo="Por dónde llegan las consultas">
            <ul className="space-y-2">
              {Object.entries(datos?.canales ?? {})
                .sort((a, b) => b[1] - a[1])
                .map(([canal, n]) => (
                  <li key={canal} className="flex items-center gap-3 text-sm">
                    <span className="w-14 shrink-0">{NOMBRE_CANAL[canal] ?? canal}</span>
                    <span className="h-1.5 flex-1 rounded-full bg-white/6">
                      <span className="block h-1.5 rounded-full bg-celeste" style={{ width: `${(n / (totalCanales || 1)) * 100}%` }} />
                    </span>
                    <span className="w-20 shrink-0 text-right font-mono text-xs text-niebla">
                      {miles(n)} · {Math.round((n / (totalCanales || 1)) * 100)} %
                    </span>
                  </li>
                ))}
            </ul>
          </Tarjeta>
        </aside>
      </div>
    </div>
  );
}
