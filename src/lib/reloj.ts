import type { Coord } from "./tipos";

/**
 * «Seguir mi viaje»: un reloj que corre en el celular del pasajero con su GPS.
 * Es lógica pura (sin navegador ni servidor) para poder probarla y usarla de los dos lados.
 *
 * NO es un taxímetro homologado: es un control ciudadano. El GPS del teléfono erra varios
 * metros y la regla de espera es provisoria hasta tener el cuadro tarifario oficial.
 */

/** Lo que hace falta de la tarifa para calcular un viaje medido (lo sirve /api/tarifa). */
export type TarifaReloj = {
  bajadaBandera: number;
  metrosPorFicha: number;
  valorFicha: number;
  esperaPorMinuto: number;
  nocturna: { desde: number; hasta: number; recargo: number };
  redondeo: number;
  vigente: boolean;
};

export type Fix = Coord & { precision: number; t: number };

export type EstadoViaje = {
  inicio: number;
  origen: Coord | null;
  ultimo: Fix | null;
  distanciaM: number;
  esperaS: number;
  /** Tramos sin señal (pantalla apagada, otra app adelante): se completan con una estimación. */
  huecos: number;
  huecoM: number;
};

export const REGLAS = {
  /** Lecturas con más error que esto se descartan. */
  precisionMaxM: 50,
  /** Por debajo de este movimiento entre lecturas, el auto se considera detenido. */
  quietoM: 6,
  /** Avanzando más lento que esto también corre la espera (5 km/h). */
  lentoMs: 1.4,
  /** Sin lecturas durante este tiempo: se considera un hueco de señal. */
  huecoS: 25,
  /** En un hueco, la línea recta se estira para parecerse a las calles. */
  factorCalle: 1.3,
  /** Velocidad urbana supuesta para repartir el tiempo de un hueco (25 km/h). */
  velocidadHuecoMs: 6.9,
} as const;

export const viajeNuevo = (t: number): EstadoViaje => ({ inicio: t, origen: null, ultimo: null, distanciaM: 0, esperaS: 0, huecos: 0, huecoM: 0 });

export const metrosEntre = (a: Coord, b: Coord) => Math.hypot((a.lat - b.lat) * 111_320, (a.lng - b.lng) * 111_320 * Math.cos((a.lat * Math.PI) / 180));

/** Suma una lectura del GPS al viaje. Devuelve un estado nuevo (no modifica el anterior). */
export function avanzar(e: EstadoViaje, fix: Fix): EstadoViaje {
  if (!(fix.precision <= REGLAS.precisionMaxM)) return e;
  if (!e.ultimo) return { ...e, origen: { lat: fix.lat, lng: fix.lng }, ultimo: fix };
  const dt = (fix.t - e.ultimo.t) / 1000;
  if (dt <= 0) return e;
  const d = metrosEntre(e.ultimo, fix);

  if (dt > REGLAS.huecoS) {
    const estimado = d * REGLAS.factorCalle;
    const andando = estimado / REGLAS.velocidadHuecoMs;
    return { ...e, ultimo: fix, distanciaM: e.distanciaM + estimado, esperaS: e.esperaS + Math.max(0, dt - andando), huecos: e.huecos + 1, huecoM: e.huecoM + estimado };
  }
  // Quieto: corre la espera y NO se mueve el punto de referencia, así el temblor del GPS no suma metros.
  if (d < Math.max(REGLAS.quietoM, fix.precision * 0.5)) return { ...e, ultimo: { ...e.ultimo, t: fix.t }, esperaS: e.esperaS + dt };
  return { ...e, ultimo: fix, distanciaM: e.distanciaM + d, esperaS: e.esperaS + (d / dt < REGLAS.lentoMs ? dt : 0) };
}

export function esNocturnaReloj(t: TarifaReloj, hora: number) {
  const { desde, hasta } = t.nocturna;
  return desde > hasta ? hora >= desde || hora < hasta : hora >= desde && hora < hasta;
}

/** Importe de un viaje medido: bajada + fichas por distancia + minutos de espera (+ nocturna). */
export function importeDeViaje(t: TarifaReloj, distanciaM: number, esperaS: number, hora: number) {
  const fichas = Math.ceil(distanciaM / t.metrosPorFicha);
  const porDistancia = fichas * t.valorFicha;
  const porEspera = (esperaS / 60) * t.esperaPorMinuto;
  const nocturna = esNocturnaReloj(t, hora);
  const exacto = (t.bajadaBandera + porDistancia + porEspera) * (nocturna ? 1 + t.nocturna.recargo : 1);
  return { fichas, porDistancia, porEspera: Math.round(porEspera), nocturna, exacto, total: Math.round(exacto / t.redondeo) * t.redondeo };
}

export type VeredictoViaje = "normal" | "algo_alto" | "muy_alto";
/** El GPS del celular no es exacto: se tolera un 15 % antes de decir que cobraron de más. */
export const veredictoDeViaje = (cobrado: number, calculado: number): VeredictoViaje => (cobrado <= calculado * 1.15 ? "normal" : cobrado <= calculado * 1.4 ? "algo_alto" : "muy_alto");
