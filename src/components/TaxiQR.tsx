"use client";

import { AlertTriangle, BadgeCheck, CheckCircle2, ChevronRight, Loader2, Receipt, ShieldAlert } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useParams } from "next/navigation";
import BotonTema from "./BotonTema";
import { useEffect, useState } from "react";
import type { Lugar } from "@/lib/tipos";
import { CampoLugar, pedir } from "./Cotizador";

type Taxi = { licencia: string; patente: string; vehiculo: string; estado: "habilitado" | "vencido" | "suspendido"; vence: string | null; demo: boolean };
type Comparacion = { veredicto: "normal" | "algo_alto" | "muy_alto"; estimado: number; minimo: number; maximo: number; diferencia: number; porcentaje: number; reporte: number | null; origen: Lugar; destino: Lugar; distanciaM: number; vigente: boolean };

const pesos = (n: number) => new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 }).format(n);
const fecha = (iso: string) => new Date(iso + "T12:00:00").toLocaleDateString("es-AR", { day: "numeric", month: "long", year: "numeric" });

const ESTADOS = {
  habilitado: { color: "bg-[#15803d]", Icono: BadgeCheck, titulo: "Taxi habilitado", texto: "Este vehículo figura con la habilitación municipal al día." },
  vencido: { color: "bg-[#c2410c]", Icono: AlertTriangle, titulo: "Habilitación vencida", texto: "Este vehículo figura en el padrón, pero su habilitación no está al día." },
  suspendido: { color: "bg-[#d42d20]", Icono: ShieldAlert, titulo: "Habilitación suspendida", texto: "Este vehículo no está autorizado a prestar servicio en este momento." },
  desconocido: { color: "bg-[#d42d20]", Icono: ShieldAlert, titulo: "No figura en el padrón", texto: "No encontramos un taxi habilitado con este número de licencia." },
};

export default function TaxiQR() {
  const { licencia } = useParams<{ licencia: string }>();
  const [taxi, setTaxi] = useState<Taxi | null | undefined>(undefined);
  const [abierto, setAbierto] = useState(false);
  const [origen, setOrigen] = useState<Lugar | null>(null);
  const [destino, setDestino] = useState<Lugar | null>(null);
  const [activo, setActivo] = useState<"origen" | "destino">("origen");
  const [monto, setMonto] = useState("");
  const [comentario, setComentario] = useState("");
  const [cargando, setCargando] = useState<false | "comparar" | "enviar">(false);
  const [res, setRes] = useState<Comparacion | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let vivo = true;
    fetch(`/api/taxi/${encodeURIComponent(licencia)}`)
      .then(async (r) => (r.ok ? ((await r.json()) as { taxi: Taxi }).taxi : null))
      .then((t) => vivo && setTaxi(t))
      .catch(() => vivo && setTaxi(null));
    return () => {
      vivo = false;
    };
  }, [licencia]);

  const cobrado = Number(monto.replace(/\D/g, ""));
  const listo = origen && destino && cobrado >= 500;

  const comparar = async (enviar: boolean) => {
    if (!listo) return;
    setCargando(enviar ? "enviar" : "comparar");
    setError("");
    try {
      setRes(
        await pedir<Comparacion>("/api/reportes", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ licencia, origen, destino, cobrado, comentario, enviar }),
        }),
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "No pudimos comparar.");
    } finally {
      setCargando(false);
    }
  };

  const cambiar = () => setRes(null);
  const e = taxi === undefined ? null : ESTADOS[taxi?.estado ?? "desconocido"];
  const numero = licencia.replace(/\D/g, "") || "—";

  return (
    <main className="mx-auto min-h-dvh max-w-md space-y-4 bg-crema p-4 pb-10">
      <header className="flex items-center gap-2.5">
        <span className="grid size-9 place-items-center rounded-full bg-white shadow-sm">
          <Image src="/marca/isotipo-smt.png" alt="Municipalidad de San Miguel de Tucumán" width={24} height={24} />
        </span>
        <p className="leading-tight">
          <span className="block text-sm font-semibold text-tinta">
            tax<span className="text-azul-fuerte">IA</span>
          </span>
          <span className="block text-[9px] font-medium uppercase tracking-[0.18em] text-tinta-3">San Miguel de Tucumán</span>
        </p>
        <BotonTema className="ml-auto size-10 shadow-none" />
      </header>

      {!e ? (
        <div className="flex items-center gap-2.5 rounded-3xl bg-papel p-6 text-sm text-tinta-2">
          <Loader2 className="size-4 animate-spin text-azul" /> Consultando el padrón…
        </div>
      ) : (
        <section className={`aparecer overflow-hidden rounded-3xl text-white ${e.color}`}>
          <div className="flex items-start gap-3 p-5">
            <e.Icono className="mt-0.5 size-8 shrink-0" />
            <div>
              <h1 className="text-xl font-bold leading-tight">{e.titulo}</h1>
              <p className="mt-1 text-sm text-white/85">{e.texto}</p>
            </div>
          </div>
          <dl className="grid grid-cols-2 gap-px bg-white/15 text-sm">
            <div className="bg-black/15 px-5 py-3">
              <dt className="text-[10px] font-semibold uppercase tracking-[0.14em] text-white/65">Licencia</dt>
              <dd className="font-mono text-lg font-bold">N.º {numero}</dd>
            </div>
            <div className="bg-black/15 px-5 py-3">
              <dt className="text-[10px] font-semibold uppercase tracking-[0.14em] text-white/65">Patente</dt>
              <dd className="font-mono text-lg font-bold">{taxi?.patente ?? "—"}</dd>
            </div>
            {taxi && (
              <>
                <div className="bg-black/15 px-5 py-3">
                  <dt className="text-[10px] font-semibold uppercase tracking-[0.14em] text-white/65">Vehículo</dt>
                  <dd className="font-medium">{taxi.vehiculo}</dd>
                </div>
                <div className="bg-black/15 px-5 py-3">
                  <dt className="text-[10px] font-semibold uppercase tracking-[0.14em] text-white/65">Vigencia</dt>
                  <dd className="font-medium">{taxi.vence ? fecha(taxi.vence) : "—"}</dd>
                </div>
              </>
            )}
          </dl>
        </section>
      )}

      {taxi && <p className="px-1 text-xs text-tinta-2">Fijate que la patente coincida con la del auto. Si no coincide, el código no corresponde a este vehículo.</p>}
      {taxi?.demo && <p className="rounded-2xl bg-amarillo px-3.5 py-2 text-xs font-semibold text-noche">Padrón de demostración: este taxi es ficticio.</p>}

      <Link href="/" className="flex items-center justify-between rounded-3xl bg-noche px-5 py-4 text-white">
        <span>
          <span className="block font-semibold">¿Cuánto sale mi viaje?</span>
          <span className="block text-xs text-white/60">Conocé el precio estimado antes de arrancar</span>
        </span>
        <ChevronRight className="size-5 text-amarillo" />
      </Link>

      <Link href={`/viaje?taxi=${numero}`} className="flex items-center justify-between rounded-3xl border border-borde bg-papel px-5 py-4">
        <span>
          <span className="block font-semibold text-tinta">Seguir mi viaje</span>
          <span className="block text-xs text-tinta-2">Controlá con tu GPS cuánto va marcando el reloj</span>
        </span>
        <ChevronRight className="size-5 text-azul-fuerte" />
      </Link>

      <section className="rounded-3xl border border-borde bg-papel">
        <button type="button" onClick={() => setAbierto((v) => !v)} aria-expanded={abierto} className="flex w-full items-center justify-between px-5 py-4 text-left">
          <span className="flex items-center gap-3">
            <Receipt className="size-5 text-azul-fuerte" />
            <span>
              <span className="block font-semibold text-tinta">¿Te cobraron de más?</span>
              <span className="block text-xs text-tinta-3">Compará lo que pagaste con el precio estimado</span>
            </span>
          </span>
          <ChevronRight className={`size-5 text-tinta-3 transition ${abierto ? "rotate-90" : ""}`} />
        </button>

        {abierto && (
          <div className="space-y-3 border-t border-borde p-4">
            {!res && (
              <>
                <CampoLugar cual="origen" valor={origen} activo={activo === "origen" && !origen} onActivar={() => setActivo("origen")} onElegir={(l) => { setOrigen(l); setActivo("destino"); }} onLimpiar={() => setOrigen(null)} />
                <CampoLugar cual="destino" valor={destino} activo={activo === "destino" && !destino} onActivar={() => setActivo("destino")} onElegir={setDestino} onLimpiar={() => setDestino(null)} />
                <label className="block rounded-2xl border border-borde bg-papel px-3.5 py-2.5">
                  <span className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-tinta-3">¿Cuánto te cobraron?</span>
                  <span className="flex items-center gap-1 font-mono text-lg font-bold text-tinta">
                    $
                    <input inputMode="numeric" value={monto} onChange={(ev) => setMonto(ev.target.value.replace(/\D/g, "").slice(0, 7))} placeholder="0" className="w-full bg-transparent outline-none placeholder:text-tinta-3/50" />
                  </span>
                </label>
                <button type="button" onClick={() => comparar(false)} disabled={!listo || !!cargando} className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-azul px-4 py-3 text-sm font-semibold text-white disabled:opacity-40">
                  {cargando === "comparar" && <Loader2 className="size-4 animate-spin" />} Comparar
                </button>
              </>
            )}

            {error && (
              <p role="alert" className="rounded-2xl border border-[#e8590c]/25 bg-[#e8590c]/8 px-3.5 py-2.5 text-sm text-aviso">
                {error}
              </p>
            )}

            {res && (
              <div className="aparecer space-y-3">
                <p className="text-xs text-tinta-3">
                  {res.origen.nombre} → {res.destino.nombre} · {(res.distanciaM / 1000).toLocaleString("es-AR", { maximumFractionDigits: 1 })} km
                </p>
                <div className="grid grid-cols-2 gap-2 text-center">
                  <div className="rounded-2xl bg-crema p-3">
                    <p className="font-mono text-xl font-bold text-tinta">{pesos(cobrado)}</p>
                    <p className="text-[10px] uppercase tracking-wider text-tinta-3">Te cobraron</p>
                  </div>
                  <div className="rounded-2xl bg-crema p-3">
                    <p className="font-mono text-xl font-bold text-tinta">{pesos(res.estimado)}</p>
                    <p className="text-[10px] uppercase tracking-wider text-tinta-3">Estimado (hasta {pesos(res.maximo)})</p>
                  </div>
                </div>

                {res.veredicto === "normal" ? (
                  <p className="flex items-start gap-2.5 rounded-2xl bg-[#15803d]/10 px-3.5 py-3 text-sm text-bien">
                    <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
                    Está dentro de lo esperable para ese recorrido.
                  </p>
                ) : res.reporte ? (
                  <p className="flex items-start gap-2.5 rounded-2xl bg-[#15803d]/10 px-3.5 py-3 text-sm text-bien">
                    <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
                    <span>
                      Reporte <strong className="font-mono">#{res.reporte}</strong> enviado a Movilidad Urbana. Es anónimo y ayuda a orientar los controles. Gracias.
                    </span>
                  </p>
                ) : (
                  <>
                    <p className="flex items-start gap-2.5 rounded-2xl bg-[#c2410c]/10 px-3.5 py-3 text-sm text-aviso">
                      <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                      <span>
                        Pagaste <strong>{pesos(res.diferencia)}</strong> más que el máximo estimado ({res.porcentaje} % sobre el precio típico). Puede haber una explicación (esperas largas, desvíos, cortes), pero {res.veredicto === "muy_alto" ? "la diferencia es grande" : "está por encima de lo habitual"}.
                      </span>
                    </p>
                    <label className="block text-xs text-tinta-2">
                      ¿Querés contar algo más? (opcional)
                      <textarea value={comentario} onChange={(ev) => setComentario(ev.target.value)} maxLength={400} rows={2} placeholder="Ej.: no encendió el reloj" className="mt-1 w-full rounded-2xl border border-borde bg-papel px-3.5 py-2.5 text-sm text-tinta outline-none focus:border-azul" />
                    </label>
                    <p className="text-[11px] text-tinta-3">No escribas datos personales tuyos ni de otras personas. El reporte es anónimo.</p>
                    <button type="button" onClick={() => comparar(true)} disabled={!!cargando} className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-noche px-4 py-3 text-sm font-semibold text-white disabled:opacity-40">
                      {cargando === "enviar" && <Loader2 className="size-4 animate-spin" />} Enviar reporte anónimo
                    </button>
                  </>
                )}
                {!res.reporte && (
                  <button type="button" onClick={cambiar} className="w-full text-center text-xs font-semibold text-azul-fuerte">
                    Cambiar los datos
                  </button>
                )}
                {!res.vigente && <p className="text-[11px] text-tinta-3">La comparación usa valores de tarifa de prueba, todavía no oficiales.</p>}
              </div>
            )}
          </div>
        )}
      </section>

      <p className="px-1 text-[11px] leading-relaxed text-tinta-3">La estimación es orientativa: el importe válido es el que marca el reloj taxímetro. Para una denuncia formal, comunicate con Movilidad Urbana.</p>
    </main>
  );
}
