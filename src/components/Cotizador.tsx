"use client";

import { PARADAS } from "@/config/paradas";
import { useTema } from "@/lib/tema";
import { aWavBase64 } from "@/lib/voz";
import BotonTema from "./BotonTema";
import {
  ArrowUpDown,
  ChevronRight,
  Timer,
  Mic,
  Square,
  ChevronDown,
  Clock,
  LocateFixed,
  Loader2,
  MapPin,
  Moon,
  QrCode,
  Route,
  Share2,
  Sparkles,
  X,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Cotizacion, Lugar, PuntoQR } from "@/lib/tipos";
import Mapa from "./Mapa";

const pesos = (n: number) =>
  new Intl.NumberFormat("es-AR", {
    style: "currency",
    currency: "ARS",
    maximumFractionDigits: 0,
  }).format(n);

type Sugerido = {
  destino: Lugar;
  estimado: number;
  minutos: number;
  km: number;
};
type Campo = "origen" | "destino";

export async function pedir<T>(url: string, init?: RequestInit): Promise<T> {
  const r = await fetch(url, init);
  const j = await r.json().catch(() => ({}));
  if (!r.ok)
    throw new Error(
      (j as { mensaje?: string }).mensaje ?? "Algo salió mal. Probá de nuevo.",
    );
  return j as T;
}

export function CampoLugar({
  cual,
  valor,
  activo,
  bloqueado,
  onActivar,
  onElegir,
  onLimpiar,
}: {
  cual: Campo;
  valor: Lugar | null;
  activo: boolean;
  bloqueado?: boolean;
  onActivar: () => void;
  onElegir: (l: Lugar) => void;
  onLimpiar: () => void;
}) {
  const [texto, setTexto] = useState("");
  const [opciones, setOpciones] = useState<Lugar[]>([]);
  const [abierto, setAbierto] = useState(false);
  const turno = useRef(0);

  useEffect(() => {
    const q = texto.trim();
    if (q.length < 3) return;
    const mio = ++turno.current;
    const t = setTimeout(async () => {
      try {
        const j = await pedir<{ lugares: Lugar[] }>(
          `/api/lugares?q=${encodeURIComponent(q)}`,
        );
        if (mio === turno.current) setOpciones(j.lugares);
      } catch {
        /* sin sugerencias */
      }
    }, 280);
    return () => clearTimeout(t);
  }, [texto]);

  const etiqueta = cual === "origen" ? "Desde" : "Hasta";
  return (
    <div className="relative">
      <div
        className={`flex items-center gap-3 rounded-2xl border bg-papel px-3.5 py-2.5 transition ${activo ? "border-azul ring-4 ring-azul/10" : "border-borde"}`}
      >
        <span
          className={
            cual === "origen"
              ? "size-3 shrink-0 rounded-full bg-azul ring-4 ring-azul/15"
              : "size-3 shrink-0 rotate-45 rounded-[3px] bg-amarillo ring-2 ring-noche"
          }
        />
        <div className="min-w-0 flex-1">
          <label
            htmlFor={`campo-${cual}`}
            className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-tinta-3"
          >
            {etiqueta}
          </label>
          {valor ? (
            <button
              type="button"
              onClick={bloqueado ? undefined : onLimpiar}
              className="block w-full truncate text-left text-[15px] font-medium text-tinta"
              title={valor.nombre}
            >
              {valor.nombre}
              {valor.detalle && (
                <span className="font-normal text-tinta-3">
                  {" "}
                  · {valor.detalle}
                </span>
              )}
            </button>
          ) : (
            <input
              id={`campo-${cual}`}
              value={texto}
              onChange={(e) => {
                setTexto(e.target.value);
                setAbierto(true);
              }}
              onFocus={() => {
                onActivar();
                setAbierto(true);
              }}
              onBlur={() => setTimeout(() => setAbierto(false), 180)}
              placeholder={
                cual === "origen"
                  ? "Calle y altura, esquina o lugar"
                  : "¿A dónde vas?"
              }
              autoComplete="off"
              className="w-full bg-transparent text-[15px] font-medium text-tinta outline-none placeholder:font-normal placeholder:text-tinta-3/80"
            />
          )}
        </div>
        {valor && !bloqueado && (
          <button
            type="button"
            onClick={onLimpiar}
            aria-label={`Cambiar ${etiqueta.toLowerCase()}`}
            className="grid size-7 shrink-0 place-items-center rounded-full text-tinta-3 hover:bg-crema-2"
          >
            <X className="size-4" />
          </button>
        )}
        {valor && bloqueado && (
          <QrCode
            className="size-4 shrink-0 text-tinta-3"
            aria-label="Fijado por el código QR"
          />
        )}
      </div>
      {abierto && !valor && texto.trim().length >= 3 && opciones.length > 0 && (
        <ul className="absolute inset-x-0 top-full z-30 mt-1.5 max-h-64 overflow-auto rounded-2xl border border-borde bg-papel p-1.5 shadow-xl shadow-noche/10">
          {opciones.map((l, i) => (
            <li key={`${l.lat},${l.lng},${i}`}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  setTexto("");
                  setAbierto(false);
                  onElegir(l);
                }}
                className="flex w-full items-start gap-2.5 rounded-xl px-2.5 py-2 text-left hover:bg-crema"
              >
                <MapPin className="mt-0.5 size-4 shrink-0 text-azul" />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium text-tinta">
                    {l.nombre}
                  </span>
                  {l.detalle && (
                    <span className="block truncate text-xs text-tinta-3">
                      {l.detalle}
                    </span>
                  )}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const MAX_SEGUNDOS = 15;

export default function Cotizador({ qr }: { qr?: string }) {
  const [origen, setOrigen] = useState<Lugar | null>(null);
  const [destino, setDestino] = useState<Lugar | null>(null);
  const [activo, setActivo] = useState<Campo>("origen");
  const [hora, setHora] = useState("");
  const [frase, setFrase] = useState("");
  const [cotizacion, setCotizacion] = useState<Cotizacion | null>(null);
  const [cargando, setCargando] = useState<false | "ia" | "precio" | "gps">(
    false,
  );
  const [error, setError] = useState<string | null>(null);
  const [verDesglose, setVerDesglose] = useState(false);
  const [punto, setPunto] = useState<PuntoQR | null>(null);
  const [sugeridos, setSugeridos] = useState<Sugerido[]>([]);
  const [ancho, setAncho] = useState(false);
  const turno = useRef(0);
  const tema = useTema();
  const [grabando, setGrabando] = useState(false);
  const [segundos, setSegundos] = useState(0);
  const [escuchado, setEscuchado] = useState<string | null>(null);
  const [hayMicrofono, setHayMicrofono] = useState(false);
  const grabadora = useRef<MediaRecorder | null>(null);
  const [aMano, setAMano] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 768px)");
    const f = () => {
      setAncho(mq.matches);
      setHayMicrofono(
        !!navigator.mediaDevices?.getUserMedia &&
          typeof MediaRecorder !== "undefined",
      );
    };
    f();
    mq.addEventListener("change", f);
    return () => mq.removeEventListener("change", f);
  }, []);

  // Modo QR: el origen queda fijado en el punto donde está pegado el código.
  useEffect(() => {
    if (!qr) return;
    let vivo = true;
    pedir<{ punto: PuntoQR; sugeridos: Sugerido[] }>(
      `/api/qr/${encodeURIComponent(qr)}`,
    )
      .then((j) => {
        if (!vivo) return;
        setPunto(j.punto);
        setSugeridos(j.sugeridos);
        setOrigen({
          nombre: j.punto.nombre,
          lat: j.punto.lat,
          lng: j.punto.lng,
          fuente: "qr",
        });
        setActivo("destino");
        const clave = `taxi-qr-${j.punto.codigo}`;
        if (!sessionStorage.getItem(clave)) {
          sessionStorage.setItem(clave, "1");
          fetch(`/api/qr/${j.punto.codigo}`, { method: "POST" }).catch(
            () => {},
          );
        }
      })
      .catch(
        (e: Error) =>
          vivo &&
          setError(
            `${e.message} Igual podés cotizar eligiendo el origen a mano.`,
          ),
      );
    return () => {
      vivo = false;
    };
  }, [qr]);

  const cotizar = useCallback(
    async (o: Lugar | string, d: Lugar | string, cuando: string) => {
      const mio = ++turno.current;
      setCargando("precio");
      setError(null);
      try {
        const c = await pedir<Cotizacion>("/api/v1/cotizar", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            origen: o,
            destino: d,
            cuando: cuando || null,
            canal: punto ? "qr" : "web",
            qr: punto?.codigo,
          }),
        });
        if (mio !== turno.current) return;
        setCotizacion(c);
        setOrigen((prev) => (prev?.fuente === "qr" ? prev : c.origen));
        setDestino(c.destino);
      } catch (e) {
        if (mio !== turno.current) return;
        setCotizacion(null);
        setError(e instanceof Error ? e.message : "No pudimos cotizar.");
      } finally {
        if (mio === turno.current) setCargando(false);
      }
    },
    [punto],
  );

  const elegir = (cual: Campo, l: Lugar) => {
    const o = cual === "origen" ? l : origen;
    const d = cual === "destino" ? l : destino;
    if (cual === "origen") setOrigen(l);
    else setDestino(l);
    setCotizacion(null);
    if (o && d) cotizar(o, d, hora);
    else setActivo(o ? "destino" : "origen");
  };

  const limpiar = (cual: Campo) => {
    turno.current++;
    if (cual === "origen") setOrigen(null);
    else setDestino(null);
    setCotizacion(null);
    setCargando(false);
    setError(null);
    setActivo(cual);
  };

  const tocarMapa = async (c: { lat: number; lng: number }) => {
    const cual: Campo = punto
      ? "destino"
      : !origen
        ? "origen"
        : !destino
          ? "destino"
          : activo;
    try {
      const j = await pedir<{ lugar: Lugar }>(
        `/api/lugares?lat=${c.lat}&lng=${c.lng}`,
      );
      elegir(cual, j.lugar);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No pudimos ubicar ese punto.");
    }
  };

  const tocarParada = (codigo: string) => {
    const p = PARADAS.find((x) => x.codigo === codigo);
    if (!p) return;
    const cual: Campo = punto
      ? "destino"
      : !origen
        ? "origen"
        : !destino
          ? "destino"
          : activo;
    elegir(cual, {
      nombre: `Parada ${p.nombre}`,
      detalle: `Parada oficial · ${p.unidades} taxis`,
      lat: p.lat,
      lng: p.lng,
      fuente: "mapa",
    });
  };

  const usarGPS = () => {
    if (!navigator.geolocation)
      return setError("Tu navegador no permite obtener la ubicación.");
    setCargando("gps");
    setError(null);
    navigator.geolocation.getCurrentPosition(
      async (p) => {
        try {
          const j = await pedir<{ lugar: Lugar }>(
            `/api/lugares?lat=${p.coords.latitude}&lng=${p.coords.longitude}`,
          );
          setCargando(false);
          elegir("origen", { ...j.lugar, fuente: "gps" });
        } catch (e) {
          setCargando(false);
          setError(e instanceof Error ? e.message : "No pudimos ubicarte.");
        }
      },
      () => {
        setCargando(false);
        setError(
          "No pudimos acceder a tu ubicación. Escribí el origen o tocá el mapa.",
        );
      },
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  };

  type Entendido = {
    origen: string | null;
    destino: string | null;
    hora: string | null;
    transcripcion?: string;
  };

  /** Con lo que entendió la IA (de un audio o de una frase escrita), arma y pide la cotización. */
  const seguirCon = async (v: Entendido) => {
    const o = punto ? origen : (v.origen ?? origen);
    if (v.hora) setHora(v.hora);
    if (!v.destino)
      throw new Error(
        "No entendí a dónde querés ir. Probá con algo como: «de la terminal al aeropuerto».",
      );
    if (!o) {
      setCargando(false);
      setActivo("origen");
      setError(
        `Entendí que vas a «${v.destino}». ¿Desde dónde salís? Escribilo, tocá el mapa o usá tu ubicación.`,
      );
      const j = await pedir<{ lugares: Lugar[] }>(
        `/api/lugares?q=${encodeURIComponent(v.destino)}`,
      );
      if (j.lugares[0]) setDestino(j.lugares[0]);
      return;
    }
    setFrase("");
    await cotizar(o, v.destino, v.hora ?? hora);
  };

  const interpretar = async (cuerpo: { texto: string } | { audio: string }) => {
    setCargando("ia");
    setError(null);
    try {
      const v = await pedir<Entendido>("/api/interpretar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...cuerpo, origenQR: punto?.nombre }),
      });
      if ("audio" in cuerpo) {
        if (!v.transcripcion)
          throw new Error(
            "No te escuché bien. Probá de nuevo, más cerca del micrófono, o escribilo.",
          );
        setEscuchado(v.transcripcion);
      }
      await seguirCon(v);
    } catch (err) {
      setCargando(false);
      setError(
        err instanceof Error ? err.message : "No pudimos interpretar el viaje.",
      );
    }
  };

  const enviarFrase = (e: React.FormEvent) => {
    e.preventDefault();
    if (frase.trim().length < 3 || cargando) return;
    setEscuchado(null);
    void interpretar({ texto: frase });
  };

  const pararDeGrabar = () => {
    if (grabadora.current?.state === "recording") grabadora.current.stop();
  };

  const grabar = async () => {
    if (grabando) return pararDeGrabar();
    if (cargando) return;
    setError(null);
    setEscuchado(null);
    let flujo: MediaStream;
    try {
      flujo = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      return setError(
        "Necesitamos permiso para usar el micrófono. Si preferís, escribí tu viaje.",
      );
    }
    const partes: Blob[] = [];
    const g = new MediaRecorder(flujo);
    grabadora.current = g;
    g.ondataavailable = (ev) => ev.data.size > 0 && partes.push(ev.data);
    g.onstop = async () => {
      flujo.getTracks().forEach((t) => t.stop());
      clearInterval(reloj);
      setGrabando(false);
      setSegundos(0);
      try {
        setCargando("ia");
        const wav = await aWavBase64(new Blob(partes, { type: g.mimeType }));
        await interpretar({ audio: wav });
      } catch {
        setCargando(false);
        setError("No pudimos procesar el audio. Probá de nuevo o escribilo.");
      }
    };
    const inicio = Date.now();
    const reloj = setInterval(() => {
      const s = Math.floor((Date.now() - inicio) / 1000);
      setSegundos(s);
      if (s >= MAX_SEGUNDOS) pararDeGrabar();
    }, 250);
    g.start();
    setGrabando(true);
  };

  const cambiarHora = (h: string) => {
    setHora(h);
    if (origen && destino) cotizar(origen, destino, h);
  };

  const invertir = () => {
    if (punto || !origen || !destino) return;
    setOrigen(destino);
    setDestino(origen);
    cotizar(destino, origen, hora);
  };

  const compartir = async () => {
    if (!cotizacion) return;
    const texto = `${cotizacion.texto}\n${window.location.origin}`;
    if (navigator.share) await navigator.share({ text: texto }).catch(() => {});
    else
      window.open(
        `https://wa.me/?text=${encodeURIComponent(texto)}`,
        "_blank",
        "noopener",
      );
  };

  const t = cotizacion?.tarifa;
  const verCampos = aMano || !!punto || !!origen || !!destino;
  return (
    <main className="relative h-dvh w-full overflow-hidden bg-crema-2">
      <Mapa
        tema={tema}
        className="absolute inset-0"
        origen={origen}
        destino={destino}
        ruta={cotizacion?.geometria ?? null}
        onClick={tocarMapa}
        paradas={PARADAS}
        onParada={tocarParada}
        relleno={
          ancho
            ? { top: 90, bottom: 90, left: 500, right: 90 }
            : { top: 90, bottom: 420, left: 50, right: 50 }
        }
      />

      <p className="pointer-events-none absolute bottom-7 right-3 z-10 hidden items-center gap-2 rounded-full bg-papel/90 px-3 py-1.5 text-[11px] font-semibold text-tinta shadow md:flex">
        <span className="size-2.5 rounded-full border-2 border-noche bg-amarillo" />{" "}
        {PARADAS.length} paradas oficiales de taxi
      </p>

      {/* Marca */}
      <header className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-center gap-2 p-3 md:p-5">
        <div className="pointer-events-auto flex items-center gap-2.5 rounded-full bg-noche py-1.5 pl-2 pr-4 text-white shadow-lg shadow-noche/25">
          <span className="grid size-8 place-items-center rounded-full bg-white">
            <Image
              src="/marca/isotipo-smt.png"
              alt="Municipalidad de San Miguel de Tucumán"
              width={22}
              height={22}
            />
          </span>
          <span className="leading-tight">
            <span className="block text-sm font-semibold">
              tax<span className="text-amarillo">IA</span>
            </span>
            <span className="block text-[9px] font-medium uppercase tracking-[0.18em] text-white/60">
              San Miguel de Tucumán
            </span>
          </span>
        </div>
        <BotonTema className="pointer-events-auto" />
      </header>

      {/* Panel: hoja inferior en el celular, tarjeta lateral en pantallas anchas */}
      <section
        aria-label="Cotizador de viaje"
        className="absolute inset-x-0 bottom-0 z-20 max-h-[72dvh] overflow-y-auto rounded-t-[28px] bg-crema shadow-[0_-12px_40px_rgb(3_14_36/0.18)] md:inset-x-auto md:bottom-5 md:left-5 md:top-[76px] md:max-h-none md:w-[420px] md:rounded-[28px] md:shadow-2xl md:shadow-noche/20"
      >
        <div className="mx-auto mt-2.5 h-1 w-10 rounded-full bg-borde md:hidden" />
        <div className="space-y-4 p-4 pt-3 md:p-5">
          {punto ? (
            <div className="flex items-center gap-3 rounded-2xl bg-noche px-4 py-3 text-white">
              <QrCode className="size-5 shrink-0 text-amarillo" />
              <p className="min-w-0 text-sm leading-snug">
                <span className="block text-[10px] font-semibold uppercase tracking-[0.16em] text-white/55">
                  Estás en
                </span>
                <span className="block truncate font-semibold">
                  {punto.nombre}
                </span>
              </p>
            </div>
          ) : (
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-azul-fuerte">
                Cotizador oficial de taxis
              </p>
              <h1 className="mt-1 text-[26px] font-bold leading-[1.1] tracking-tight text-tinta">
                ¿Cuánto sale <em className="text-azul-fuerte">tu viaje</em>?
              </h1>
            </div>
          )}

          {/* Opción principal: pedirle el viaje a la IA, escrito o hablado */}
          <section
            className="rounded-3xl bg-noche p-4 text-white"
            aria-label="Cotizá con inteligencia artificial"
          >
            <p className="flex items-center gap-2 text-sm font-semibold">
              <Sparkles className="size-4 text-amarillo" />{" "}
              {punto
                ? "Contale a la IA a dónde vas"
                : "Contale a la IA tu viaje"}
            </p>
            <form
              onSubmit={enviarFrase}
              className="mt-3 flex items-center gap-1.5 rounded-2xl bg-white/10 p-1.5 pl-3.5 ring-1 ring-white/10 focus-within:ring-amarillo/60"
            >
              <label htmlFor="frase" className="sr-only">
                Contá tu viaje con tus palabras
              </label>
              <input
                id="frase"
                value={grabando ? "" : frase}
                onChange={(e) => setFrase(e.target.value)}
                disabled={grabando}
                placeholder={
                  grabando
                    ? `Te escucho… ${segundos} s`
                    : cargando === "ia" && escuchado === null && !frase
                      ? "Entendiendo tu pedido…"
                      : punto
                        ? "«Al aeropuerto a las 23»"
                        : "«De la terminal al Padilla a las 23»"
                }
                autoComplete="off"
                className="min-w-0 flex-1 bg-transparent py-2.5 text-[15px] text-white outline-none placeholder:text-white/45"
              />
              {hayMicrofono && (
                <button
                  type="button"
                  onClick={grabar}
                  disabled={!grabando && !!cargando}
                  aria-pressed={grabando}
                  aria-label={
                    grabando ? "Terminar de grabar" : "Decirlo con la voz"
                  }
                  title={grabando ? "Terminar de grabar" : "Decirlo con la voz"}
                  className={`relative grid size-10 shrink-0 place-items-center rounded-xl transition disabled:opacity-40 ${grabando ? "bg-[#ff5a4f] text-white" : "bg-white/10 text-white hover:bg-white/20"}`}
                >
                  {grabando && (
                    <span className="pulso-voz absolute inset-0 rounded-xl bg-[#ff5a4f]" />
                  )}
                  {grabando ? (
                    <Square className="relative size-4 fill-current" />
                  ) : (
                    <Mic className="relative size-5" />
                  )}
                </button>
              )}
              <button
                type="submit"
                disabled={frase.trim().length < 3 || !!cargando || grabando}
                className="grid h-10 shrink-0 place-items-center rounded-xl bg-amarillo px-4 text-sm font-semibold text-noche transition hover:brightness-95 disabled:opacity-40"
              >
                {cargando === "ia" ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  "Cotizar"
                )}
              </button>
            </form>
            {escuchado && !grabando && (
              <p className="aparecer mt-2 rounded-xl bg-white/8 px-3 py-2 text-xs text-white/80">
                <span className="text-white/50">Entendí: </span>«{escuchado}»
              </p>
            )}
            <p className="mt-2.5 text-[11px] leading-snug text-white/50">
              {hayMicrofono
                ? "Escribilo como lo dirías, o tocá el micrófono y decilo. El audio no se guarda."
                : "Escribilo como lo dirías: desde dónde, a dónde y a qué hora."}
            </p>
          </section>

          {/* Alternativa: cargar origen y destino a mano */}
          {!verCampos && (
            <button
              type="button"
              onClick={() => setAMano(true)}
              className="mx-auto flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold text-azul-fuerte hover:bg-azul/10"
            >
              <MapPin className="size-3.5" /> Prefiero elegir origen y destino a
              mano
            </button>
          )}

          {verCampos && (
            <>
              <div className="relative space-y-2">
                <CampoLugar
                  cual="origen"
                  valor={origen}
                  activo={activo === "origen" && !origen}
                  bloqueado={!!punto}
                  onActivar={() => setActivo("origen")}
                  onElegir={(l) => elegir("origen", l)}
                  onLimpiar={() => limpiar("origen")}
                />
                <CampoLugar
                  cual="destino"
                  valor={destino}
                  activo={activo === "destino" && !destino}
                  onActivar={() => setActivo("destino")}
                  onElegir={(l) => elegir("destino", l)}
                  onLimpiar={() => limpiar("destino")}
                />
                {origen && destino && !punto && (
                  <button
                    type="button"
                    onClick={invertir}
                    aria-label="Invertir origen y destino"
                    className="absolute right-12 top-1/2 z-10 grid size-8 -translate-y-1/2 place-items-center rounded-full border border-borde bg-papel text-tinta-2 shadow-sm hover:text-azul"
                  >
                    <ArrowUpDown className="size-4" />
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {!origen && !punto && (
                  <button
                    type="button"
                    onClick={usarGPS}
                    disabled={cargando === "gps"}
                    className="inline-flex items-center gap-1.5 rounded-full border border-azul/25 bg-azul/5 px-3 py-1.5 text-xs font-semibold text-azul-fuerte hover:bg-azul/10"
                  >
                    {cargando === "gps" ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <LocateFixed className="size-3.5" />
                    )}
                    Usar mi ubicación
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => cambiarHora("")}
                  aria-pressed={!hora}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold ${!hora ? "border-noche bg-noche text-white oscuro:border-azul oscuro:bg-azul" : "border-borde bg-papel text-tinta-2"}`}
                >
                  <Clock className="size-3.5" />
                  Ahora
                </button>
                <label
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${hora ? "border-noche bg-noche text-white oscuro:border-azul oscuro:bg-azul" : "border-borde bg-papel text-tinta-2"}`}
                >
                  A las
                  <input
                    type="time"
                    value={hora}
                    onChange={(e) => cambiarHora(e.target.value)}
                    className="bg-transparent py-0.5 font-mono text-xs outline-none [color-scheme:light]"
                    style={hora ? { colorScheme: "dark" } : undefined}
                  />
                </label>
                {!origen || !destino ? (
                  <span className="text-xs text-tinta-3">
                    También podés tocar el mapa.
                  </span>
                ) : null}
              </div>
            </>
          )}

          {error && (
            <p
              role="alert"
              className="aparecer rounded-2xl border border-[#e8590c]/25 bg-[#e8590c]/8 px-3.5 py-2.5 text-sm text-aviso"
            >
              {error}
            </p>
          )}

          {cargando === "precio" && !cotizacion && (
            <div className="flex items-center gap-2.5 rounded-2xl bg-papel px-4 py-5 text-sm text-tinta-2">
              <span className="calle-cargando" aria-hidden="true">
                <span />
              </span>{" "}
              Calculando el recorrido…
            </div>
          )}

          {/* Destinos sugeridos desde el punto QR */}
          {punto && !cotizacion && !cargando && sugeridos.length > 0 && (
            <div>
              <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-tinta-3">
                Desde acá, ahora
              </p>
              <ul className="grid grid-cols-2 gap-2">
                {sugeridos.map((s) => (
                  <li key={s.destino.nombre}>
                    <button
                      type="button"
                      onClick={() => elegir("destino", s.destino)}
                      className="w-full rounded-2xl border border-borde bg-papel p-3 text-left transition hover:border-azul"
                    >
                      <span className="block truncate text-xs font-medium text-tinta-2">
                        {s.destino.nombre}
                      </span>
                      <span className="mt-0.5 block font-mono text-lg font-bold text-tinta">
                        {pesos(s.estimado)}
                      </span>
                      <span className="block text-[11px] text-tinta-3">
                        {s.km.toLocaleString("es-AR")} km · {s.minutos} min
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Resultado */}
          {cotizacion && t && (
            <article
              className={`aparecer overflow-hidden rounded-3xl bg-noche text-white transition-opacity ${cargando === "precio" ? "opacity-60" : ""}`}
            >
              <div className="p-5 pb-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-white/55">
                    Precio estimado ·{" "}
                    {hora
                      ? `a las ${cotizacion.cuando.etiqueta}`
                      : "saliendo ahora"}
                  </p>
                  {t.nocturna && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-semibold text-amarillo">
                      <Moon className="size-3" /> Nocturna
                    </span>
                  )}
                </div>
                <p className="mt-1.5 font-mono text-[44px] font-bold leading-none tracking-tight text-amarillo">
                  {pesos(t.estimado)}
                </p>
                <p className="mt-2 text-sm text-white/75">
                  Lo normal es entre{" "}
                  <strong className="font-semibold text-white">
                    {pesos(t.minimo)}
                  </strong>{" "}
                  y{" "}
                  <strong className="font-semibold text-white">
                    {pesos(t.maximo)}
                  </strong>
                </p>
                <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-xs text-white/70">
                  <span className="inline-flex items-center gap-1.5">
                    <Route className="size-3.5" />
                    {(cotizacion.distanciaM / 1000).toLocaleString("es-AR", {
                      maximumFractionDigits: 1,
                    })}{" "}
                    km
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="size-3.5" />≈{" "}
                    {Math.max(1, Math.round(cotizacion.duracionS / 60))} min
                  </span>
                  <span>{t.transito}</span>
                </div>
                {cotizacion.parada && cotizacion.parada.metros > 40 && (
                  <p className="mt-3 flex items-start gap-2 rounded-2xl bg-white/8 px-3 py-2 text-xs text-white/80">
                    <span className="mt-1 size-2.5 shrink-0 rounded-full border-2 border-noche bg-amarillo ring-1 ring-amarillo" />
                    <span>
                      Parada de taxis más cercana:{" "}
                      <strong className="font-semibold text-white">
                        {cotizacion.parada.nombre}
                      </strong>
                      , a {cotizacion.parada.metros} m ·{" "}
                      {cotizacion.parada.unidades} taxis
                    </span>
                  </p>
                )}
                {cotizacion.rutaAproximada && (
                  <p className="mt-3 text-xs text-amarillo/90">
                    No pudimos trazar el recorrido calle por calle: la distancia
                    es aproximada.
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={() => setVerDesglose((v) => !v)}
                aria-expanded={verDesglose}
                className="flex w-full items-center justify-between border-t border-white/10 px-5 py-3 text-xs font-semibold text-white/80 hover:bg-white/5"
              >
                ¿Cómo se calcula?
                <ChevronDown
                  className={`size-4 transition ${verDesglose ? "rotate-180" : ""}`}
                />
              </button>
              {verDesglose && (
                <dl className="space-y-2 border-t border-white/10 px-5 py-4 text-sm">
                  {t.desglose.map((d) => (
                    <div
                      key={d.concepto}
                      className="flex items-baseline justify-between gap-3"
                    >
                      <dt className="min-w-0">
                        <span className="block text-white/90">
                          {d.concepto}
                        </span>
                        <span className="block text-[11px] text-white/50">
                          {d.detalle}
                        </span>
                      </dt>
                      <dd className="shrink-0 font-mono text-white/90">
                        {pesos(d.importe)}
                      </dd>
                    </div>
                  ))}
                </dl>
              )}

              <Link
                href="/viaje"
                onClick={() => {
                  try {
                    sessionStorage.setItem("taxia-cotizacion", JSON.stringify({ estimado: t.estimado, minimo: t.minimo, maximo: t.maximo, origen: cotizacion.origen.nombre, destino: cotizacion.destino.nombre }));
                  } catch {
                    /* sin almacenamiento: el reloj funciona igual, sin la comparación */
                  }
                }}
                className="flex items-center justify-between gap-3 border-t border-white/10 px-5 py-3 text-left hover:bg-white/5"
              >
                <span className="flex items-center gap-3">
                  <Timer className="size-5 shrink-0 text-amarillo" />
                  <span>
                    <span className="block text-sm font-semibold">Seguir mi viaje</span>
                    <span className="block text-[11px] text-white/55">Al subir, controlá con tu GPS cuánto va marcando</span>
                  </span>
                </span>
                <ChevronRight className="size-4 shrink-0 text-white/50" />
              </Link>

              <div className="flex gap-2 border-t border-white/10 p-3">
                <button
                  type="button"
                  onClick={compartir}
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-2xl bg-white/10 px-4 py-2.5 text-sm font-semibold hover:bg-white/15"
                >
                  <Share2 className="size-4" /> Compartir
                </button>
                <button
                  type="button"
                  onClick={() => limpiar("destino")}
                  className="inline-flex flex-1 items-center justify-center rounded-2xl bg-amarillo px-4 py-2.5 text-sm font-semibold text-noche hover:brightness-95"
                >
                  Otro destino
                </button>
              </div>
            </article>
          )}

          <p className="text-[11px] leading-relaxed text-tinta-3">
            Es una estimación orientativa: el importe final lo marca el reloj
            taxímetro.
            {t && !t.vigente
              ? " Los valores cargados son de prueba y todavía no son oficiales."
              : ""}{" "}
            No guardamos datos personales.
          </p>
        </div>
      </section>
    </main>
  );
}
