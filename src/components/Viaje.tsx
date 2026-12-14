"use client";

import { AlertTriangle, ArrowLeft, CheckCircle2, Clock, Loader2, Route, Satellite, Square, Timer } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { avanzar, importeDeViaje, metrosEntre, viajeNuevo, type EstadoViaje, type TarifaReloj } from "@/lib/reloj";
import { pesos } from "@/lib/tarifa";
import { useTema } from "@/lib/tema";
import type { Coord } from "@/lib/tipos";
import BotonTema from "./BotonTema";
import { pedir } from "./Cotizador";
import Mapa from "./Mapa";

const CLAVE = "taxia-viaje";
const CLAVE_COTIZACION = "taxia-cotizacion";
const MAX_RASTRO = 1500;

type Guardado = { estado: EstadoViaje; hora: number; licencia: string };
type Estimacion = { estimado: number; minimo: number; maximo: number; origen: string; destino: string };
type Cierre = { estado: EstadoViaje; duracionS: number; destino: Coord | null };
type Comparacion = { calculado: number; veredicto: "normal" | "algo_alto" | "muy_alto"; diferencia: number; reporte: number | null };

const reloj = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const km = (m: number) => (m / 1000).toLocaleString("es-AR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export default function Viaje() {
  const licenciaQR = (useSearchParams().get("taxi") ?? "").replace(/\D/g, "").slice(0, 6);
  const tema = useTema();
  const [tarifa, setTarifa] = useState<TarifaReloj | null>(null);
  const [hora, setHora] = useState(12);
  const [licencia, setLicencia] = useState(licenciaQR);
  const [estimacion, setEstimacion] = useState<Estimacion | null>(null);
  const [estado, setEstado] = useState<EstadoViaje | null>(null);
  const [cierre, setCierre] = useState<Cierre | null>(null);
  const [ahora, setAhora] = useState(0);
  const [precision, setPrecision] = useState<number | null>(null);
  const [posicion, setPosicion] = useState<(Coord & { rumbo?: number | null }) | null>(null);
  const [rastro, setRastro] = useState<[number, number][]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pendiente, setPendiente] = useState<Guardado | null>(null);
  const [cobrado, setCobrado] = useState("");
  const [comentario, setComentario] = useState("");
  const [comparacion, setComparacion] = useState<Comparacion | null>(null);
  const [enviando, setEnviando] = useState(false);

  const vivo = useRef<EstadoViaje | null>(null);
  const guardia = useRef<{ id: number; candado: WakeLockSentinel | null } | null>(null);
  const meta = useRef({ hora: 12, licencia: "" });

  useEffect(() => {
    meta.current = { hora, licencia };
  });

  // Tarifa del servidor, estimación previa (si viene del cotizador) y viaje sin terminar (si se recargó la página).
  useEffect(() => {
    pedir<{ tarifa: TarifaReloj; hora: number }>("/api/tarifa")
      .then((j) => {
        setTarifa(j.tarifa);
        setHora(j.hora);
      })
      .catch(() => setError("No pudimos cargar la tarifa. Revisá la conexión y recargá la página."));
    void Promise.resolve().then(() => {
      try {
        const c = sessionStorage.getItem(CLAVE_COTIZACION);
        if (c) setEstimacion(JSON.parse(c) as Estimacion);
        const g = JSON.parse(localStorage.getItem(CLAVE) ?? "null") as Guardado | null;
        if (g?.estado && Date.now() - (g.estado.ultimo?.t ?? g.estado.inicio) < 3 * 3600_000) setPendiente(g);
        else localStorage.removeItem(CLAVE);
      } catch {
        /* sin almacenamiento: se empieza de cero */
      }
    });
  }, []);

  const soltar = () => {
    if (!guardia.current) return;
    navigator.geolocation.clearWatch(guardia.current.id);
    void guardia.current.candado?.release().catch(() => {});
    guardia.current = null;
  };
  useEffect(() => soltar, []);

  // Mientras dura el viaje: el segundero, y recuperar el bloqueo de pantalla al volver a la app.
  const enCurso = !!estado && !cierre;
  useEffect(() => {
    if (!enCurso) return;
    const pedirCandado = async () => {
      if (document.visibilityState !== "visible" || !guardia.current) return;
      try {
        guardia.current.candado = (await navigator.wakeLock?.request("screen")) ?? null;
      } catch {
        /* el teléfono no lo permite: se avisa en pantalla que no la apaguen */
      }
    };
    void pedirCandado();
    const tic = setInterval(() => setAhora(Date.now()), 1000);
    document.addEventListener("visibilitychange", pedirCandado);
    return () => {
      clearInterval(tic);
      document.removeEventListener("visibilitychange", pedirCandado);
    };
  }, [enCurso]);

  const empezar = (previo?: Guardado) => {
    if (!navigator.geolocation) return setError("Este navegador no permite usar la ubicación.");
    setError(null);
    setPendiente(null);
    const inicial = previo?.estado ?? viajeNuevo(Date.now());
    if (previo) {
      setHora(previo.hora);
      setLicencia(previo.licencia);
      meta.current = { hora: previo.hora, licencia: previo.licencia };
    }
    vivo.current = inicial;
    setEstado(inicial);
    setAhora(Date.now());
    setRastro(inicial.ultimo ? [[inicial.ultimo.lng, inicial.ultimo.lat]] : []);
    const id = navigator.geolocation.watchPosition(
      (p) => {
        const antes = vivo.current;
        if (!antes) return;
        const fix = { lat: p.coords.latitude, lng: p.coords.longitude, precision: p.coords.accuracy, t: Date.now() };
        setPrecision(Math.round(fix.precision));
        setError(null); // volvió la señal
        const despues = avanzar(antes, fix);
        if (despues === antes) return;
        vivo.current = despues;
        setEstado(despues);
        if (despues.ultimo && (despues.ultimo.lat !== antes.ultimo?.lat || despues.ultimo.lng !== antes.ultimo?.lng)) {
          const a = antes.ultimo;
          const u = despues.ultimo;
          setPosicion({ lat: u.lat, lng: u.lng, rumbo: a && metrosEntre(a, u) > 4 ? (Math.atan2((u.lng - a.lng) * Math.cos((u.lat * Math.PI) / 180), u.lat - a.lat) * 180) / Math.PI : undefined });
          setRastro((r) => (r.length >= MAX_RASTRO ? r.filter((_, i) => i % 2 === 0) : r).concat([[u.lng, u.lat]]));
        }
        try {
          localStorage.setItem(CLAVE, JSON.stringify({ estado: despues, ...meta.current } satisfies Guardado));
        } catch {
          /* idem */
        }
      },
      (e) => setError(e.code === e.PERMISSION_DENIED ? "Necesitamos permiso para usar tu ubicación. Habilitalo en el navegador y volvé a empezar." : "Estamos sin señal de GPS. Si podés, acercá el celular a la ventanilla."),
      { enableHighAccuracy: true, maximumAge: 0, timeout: 20_000 },
    );
    guardia.current = { id, candado: null };
  };

  const terminar = () => {
    const e = vivo.current;
    if (!e) return;
    soltar();
    vivo.current = null;
    const fin = Math.max(ahora, e.ultimo?.t ?? 0, e.inicio + 1000); // el segundero ya trae la hora: alcanza con eso
    const c: Cierre = { estado: e, duracionS: Math.max(1, (fin - e.inicio) / 1000), destino: e.ultimo ? { lat: e.ultimo.lat, lng: e.ultimo.lng } : null };
    setCierre(c);
    try {
      localStorage.removeItem(CLAVE);
      sessionStorage.removeItem(CLAVE_COTIZACION);
    } catch {
      /* idem */
    }
    // Se guarda solo el resumen anónimo; el recorrido queda en el teléfono.
    void pedir("/api/viajes", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(resumen(c)) }).catch(() => {});
  };

  const resumen = (c: Cierre) => ({ licencia, origen: c.estado.origen, destino: c.destino, distanciaM: c.estado.distanciaM, esperaS: c.estado.esperaS, duracionS: c.duracionS, huecos: c.estado.huecos });

  const comparar = async (reportar: boolean) => {
    if (!cierre) return;
    setEnviando(true);
    setError(null);
    try {
      setComparacion(await pedir<Comparacion>("/api/viajes", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...resumen(cierre), cobrado: Number(cobrado), reportar, comentario }) }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "No pudimos hacer la comparación.");
    } finally {
      setEnviando(false);
    }
  };

  const e = cierre?.estado ?? estado;
  const importe = tarifa && e ? importeDeViaje(tarifa, e.distanciaM, e.esperaS, hora) : null;
  const segundos = e ? (cierre ? cierre.duracionS : Math.max(0, (ahora - e.inicio) / 1000)) : 0;
  const sinSenal = enCurso && !!e?.ultimo && ahora - e.ultimo.t > 20_000;
  const ruta: GeoJSON.LineString | null = rastro.length > 1 ? { type: "LineString", coordinates: rastro } : null;

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col bg-crema">
      <header className="flex items-center gap-2.5 p-4 pb-3">
        <Link href={licenciaQR ? `/t/${licenciaQR}` : "/"} aria-label="Volver" className="grid size-9 place-items-center rounded-full border border-borde bg-papel text-tinta-2">
          <ArrowLeft className="size-4" />
        </Link>
        <span className="grid size-9 place-items-center rounded-full bg-white shadow-sm">
          <Image src="/marca/isotipo-smt.png" alt="Municipalidad de San Miguel de Tucumán" width={24} height={24} />
        </span>
        <p className="leading-tight">
          <span className="block text-sm font-semibold text-tinta">
            tax<span className="text-azul-fuerte">IA</span> · Seguir mi viaje
          </span>
          <span className="block text-[9px] font-medium uppercase tracking-[0.18em] text-tinta-3">{licencia ? `Taxi N.º ${licencia}` : "San Miguel de Tucumán"}</span>
        </p>
        <BotonTema className="ml-auto size-10 shadow-none" />
      </header>

      {/* Antes de empezar */}
      {!e && (
        <div className="space-y-4 p-4 pt-1">
          <section className="rounded-3xl bg-noche p-5 text-white">
            <Timer className="size-7 text-amarillo" />
            <h1 className="mt-3 text-2xl font-bold leading-tight tracking-tight">
              Un reloj propio para <span className="text-amarillo">controlar tu viaje</span>
            </h1>
            <p className="mt-2 text-sm text-white/75">Con el GPS de tu celular, taxIA va sumando los metros recorridos y los minutos de espera, y te muestra cuánto debería marcar el taxímetro.</p>
            {estimacion && (
              <p className="mt-4 rounded-2xl bg-white/8 px-3.5 py-2.5 text-xs text-white/80">
                Tu cotización: <strong className="font-semibold text-white">{pesos(estimacion.estimado)}</strong> de {estimacion.origen} a {estimacion.destino}.
              </p>
            )}
            <button type="button" onClick={() => empezar()} disabled={!tarifa} className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-amarillo px-4 py-3.5 text-base font-semibold text-noche disabled:opacity-50">
              {tarifa ? "Empezar cuando arranca el taxi" : <Loader2 className="size-5 animate-spin" />}
            </button>
            {pendiente && (
              <button type="button" onClick={() => empezar(pendiente)} className="mt-2 w-full rounded-2xl bg-white/10 px-4 py-3 text-sm font-semibold">
                Seguir con el viaje que tenías abierto
              </button>
            )}
          </section>

          {!licenciaQR && (
            <label className="block rounded-2xl border border-borde bg-papel px-3.5 py-2.5">
              <span className="block text-[10px] font-semibold uppercase tracking-[0.16em] text-tinta-3">Licencia del taxi (opcional)</span>
              <input value={licencia} onChange={(ev) => setLicencia(ev.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" placeholder="El número pintado en la puerta" className="w-full bg-transparent font-mono text-base text-tinta outline-none placeholder:font-sans placeholder:text-sm placeholder:text-tinta-3" />
            </label>
          )}

          <ul className="space-y-2 px-1 text-xs text-tinta-2">
            <li>
              <strong className="font-semibold text-tinta">Dejá esta pantalla abierta</strong> durante el viaje. Si bloqueás el celular o cambiás de app, ese tramo se estima.
            </li>
            <li>
              <strong className="font-semibold text-tinta">Es un control, no un taxímetro oficial.</strong> El GPS puede errar algunos metros; el importe válido es el que marca el reloj del taxi.
            </li>
            <li>
              <strong className="font-semibold text-tinta">Tu recorrido no sale del teléfono.</strong> Al terminar guardamos solo un resumen anónimo: distancia, espera e importe.
            </li>
          </ul>
        </div>
      )}

      {/* Durante y después del viaje */}
      {e && importe && (
        <>
          <div className="relative mx-4 h-56 shrink-0 overflow-hidden rounded-3xl border border-borde">
            <Mapa tema={tema} className="absolute inset-0" ruta={ruta} posicion={enCurso ? posicion : null} seguir={enCurso} animarAuto={false} origen={e.origen} destino={cierre?.destino ?? null} relleno={{ top: 40, bottom: 40, left: 40, right: 40 }} />
            {!posicion && enCurso && (
              <p className="absolute inset-0 grid place-items-center bg-crema/80 text-sm text-tinta-2">
                <span className="inline-flex items-center gap-2">
                  <Loader2 className="size-4 animate-spin text-azul" /> Buscando tu ubicación…
                </span>
              </p>
            )}
          </div>

          <div className="space-y-4 p-4">
            <section className="rounded-3xl bg-noche p-5 text-white" aria-live="off">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-white/55">{cierre ? "El reloj debería marcar" : "Va marcando"}</p>
                {importe.nocturna && <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-semibold text-amarillo">Nocturna</span>}
              </div>
              <p className="mt-1.5 font-mono text-[52px] font-bold leading-none tracking-tight text-amarillo">{pesos(importe.total)}</p>
              <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                {[
                  { Icono: Route, valor: `${km(e.distanciaM)} km`, texto: `${importe.fichas} fichas` },
                  { Icono: Clock, valor: reloj(e.esperaS), texto: "de espera" },
                  { Icono: Timer, valor: reloj(segundos), texto: "de viaje" },
                ].map(({ Icono, valor, texto }) => (
                  <div key={texto} className="rounded-2xl bg-white/8 px-2 py-2.5">
                    <Icono className="mx-auto size-4 text-white/50" />
                    <p className="mt-1 font-mono text-base font-bold">{valor}</p>
                    <p className="text-[10px] text-white/55">{texto}</p>
                  </div>
                ))}
              </div>
              {enCurso && (
                <p className={`mt-3 flex items-center gap-2 text-[11px] ${sinSenal ? "text-amarillo" : "text-white/55"}`}>
                  <Satellite className="size-3.5 shrink-0" />
                  {sinSenal ? "Sin señal de GPS: ese tramo se va a estimar." : precision == null ? "Esperando la primera lectura del GPS…" : `GPS con ±${precision} m de precisión. Dejá esta pantalla abierta.`}
                </p>
              )}
              {e.huecos > 0 && (
                <p className="mt-2 text-[11px] text-white/55">
                  {km(e.huecoM)} km se estimaron por {e.huecos === 1 ? "un corte" : `${e.huecos} cortes`} de señal.
                </p>
              )}
              {enCurso && (
                <button type="button" onClick={terminar} className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-white px-4 py-3.5 text-base font-semibold text-noche">
                  <Square className="size-4 fill-current" /> Llegué: terminar viaje
                </button>
              )}
            </section>

            {tarifa && !tarifa.vigente && <p className="rounded-2xl bg-amarillo px-3.5 py-2 text-xs font-semibold text-noche">Valores de prueba: todavía no es el cuadro tarifario oficial.</p>}

            {cierre && (
              <section className="space-y-3 rounded-3xl border border-borde bg-papel p-5">
                {estimacion && (
                  <p className="text-sm text-tinta-2">
                    La cotización antes de subir era <strong className="font-semibold text-tinta">{pesos(estimacion.estimado)}</strong> (entre {pesos(estimacion.minimo)} y {pesos(estimacion.maximo)}).
                  </p>
                )}
                <label className="block rounded-2xl border border-borde bg-crema px-3.5 py-2.5">
                  <span className="block text-[10px] font-semibold uppercase tracking-[0.16em] text-tinta-3">¿Cuánto te cobraron?</span>
                  <span className="flex items-center gap-1 font-mono text-xl font-bold text-tinta">
                    $
                    <input
                      value={cobrado}
                      onChange={(ev) => {
                        setCobrado(ev.target.value.replace(/\D/g, "").slice(0, 7));
                        setComparacion(null);
                      }}
                      inputMode="numeric"
                      placeholder="0"
                      className="w-full bg-transparent outline-none placeholder:text-tinta-3"
                    />
                  </span>
                </label>
                {!comparacion && (
                  <button type="button" onClick={() => comparar(false)} disabled={Number(cobrado) < 500 || enviando} className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-azul px-4 py-3 text-sm font-semibold text-white disabled:opacity-40">
                    {enviando && <Loader2 className="size-4 animate-spin" />} Comparar
                  </button>
                )}
                {comparacion?.veredicto === "normal" && (
                  <p className="flex items-start gap-2.5 rounded-2xl bg-[#15803d]/10 px-3.5 py-3 text-sm text-bien">
                    <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
                    Está dentro de lo esperable para el viaje que hiciste ({pesos(comparacion.calculado)} según el recorrido medido).
                  </p>
                )}
                {comparacion && comparacion.veredicto !== "normal" && (
                  <>
                    <p className="flex items-start gap-2.5 rounded-2xl bg-[#c2410c]/10 px-3.5 py-3 text-sm text-aviso">
                      <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                      <span>
                        Te cobraron <strong className="font-semibold">{pesos(comparacion.diferencia)} más</strong> de lo que da el recorrido medido ({pesos(comparacion.calculado)}).{comparacion.veredicto === "muy_alto" ? " Es una diferencia grande." : ""}
                      </span>
                    </p>
                    {comparacion.reporte ? (
                      <p className="flex items-start gap-2.5 rounded-2xl bg-[#15803d]/10 px-3.5 py-3 text-sm text-bien">
                        <CheckCircle2 className="mt-0.5 size-4 shrink-0" /> Reporte enviado. Gracias: ayuda a Movilidad Urbana a orientar los controles.
                      </p>
                    ) : licencia ? (
                      <>
                        <textarea value={comentario} onChange={(ev) => setComentario(ev.target.value)} maxLength={300} rows={2} placeholder="Si querés, contanos qué pasó (opcional)" className="w-full rounded-2xl border border-borde bg-crema px-3.5 py-2.5 text-sm text-tinta outline-none placeholder:text-tinta-3" />
                        <button type="button" onClick={() => comparar(true)} disabled={enviando} className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-noche px-4 py-3 text-sm font-semibold text-white ring-1 ring-white/15 disabled:opacity-40">
                          {enviando && <Loader2 className="size-4 animate-spin" />} Enviar reporte anónimo del taxi N.º {licencia}
                        </button>
                      </>
                    ) : (
                      <label className="block rounded-2xl border border-borde bg-crema px-3.5 py-2.5">
                        <span className="block text-[10px] font-semibold uppercase tracking-[0.16em] text-tinta-3">Para reportarlo, poné la licencia del taxi</span>
                        <input value={licencia} onChange={(ev) => setLicencia(ev.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" placeholder="El número pintado en la puerta" className="w-full bg-transparent font-mono text-base text-tinta outline-none placeholder:font-sans placeholder:text-sm placeholder:text-tinta-3" />
                      </label>
                    )}
                  </>
                )}
                <p className="text-[11px] leading-snug text-tinta-3">La medición con el GPS del celular es orientativa. Para una denuncia formal, comunicate con Movilidad Urbana.</p>
                <Link href="/" className="block text-center text-xs font-semibold text-azul-fuerte">
                  Cotizar otro viaje
                </Link>
              </section>
            )}
          </div>
        </>
      )}

      {error && (
        <p role="alert" className="mx-4 mb-4 rounded-2xl border border-[#e8590c]/25 bg-[#e8590c]/8 px-3.5 py-2.5 text-sm text-aviso">
          {error}
        </p>
      )}
    </main>
  );
}
