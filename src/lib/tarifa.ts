import { TARIFA, factorDetencion } from "@/config/tarifa";
import type { Desglose } from "./tipos";

const TZ = "America/Argentina/Tucuman";

/** Hora local de Tucumán (0-23) y día de la semana (0=domingo) para una fecha. */
export function horaLocal(fecha: Date): { hora: number; minuto: number; dia: number; etiqueta: string } {
  const partes = new Intl.DateTimeFormat("es-AR", {
    timeZone: TZ,
    hour: "2-digit",
    minute: "2-digit",
    weekday: "short",
    hourCycle: "h23",
  }).formatToParts(fecha);
  const v = (t: string) => partes.find((p) => p.type === t)?.value ?? "";
  const dias = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
  const hora = Number(v("hour"));
  const minuto = Number(v("minute"));
  return {
    hora,
    minuto,
    dia: Math.max(0, dias.indexOf(v("weekday").replace(".", "").toLowerCase())),
    etiqueta: `${String(hora).padStart(2, "0")}:${String(minuto).padStart(2, "0")}`,
  };
}

/**
 * Interpreta "cuándo" es el viaje: ISO completo, "HH:mm" (hoy, o mañana si ya pasó) o vacío = ahora.
 */
export function resolverCuando(cuando?: string | null, ahora = new Date()): Date {
  if (!cuando) return ahora;
  const hhmm = /^(\d{1,2})(?::(\d{2}))?$/.exec(cuando.trim());
  if (hhmm) {
    const h = Number(hhmm[1]);
    const m = Number(hhmm[2] ?? 0);
    if (h > 23 || m > 59) return ahora;
    const local = horaLocal(ahora);
    let delta = (h - local.hora) * 60 + (m - local.minuto);
    if (delta < -5) delta += 24 * 60;
    return new Date(ahora.getTime() + delta * 60_000);
  }
  const d = new Date(cuando);
  return Number.isNaN(d.getTime()) ? ahora : d;
}

export function esNocturna(hora: number): boolean {
  const { desde, hasta } = TARIFA.nocturna;
  return desde > hasta ? hora >= desde || hora < hasta : hora >= desde && hora < hasta;
}

const redondear = (n: number) => Math.round(n / TARIFA.redondeo) * TARIFA.redondeo;

export function calcularTarifa(distanciaM: number, duracionS: number, hora: number) {
  const nocturna = esNocturna(hora);
  const transito = factorDetencion(hora);
  const fichas = Math.ceil(distanciaM / TARIFA.metrosPorFicha);
  const porDistancia = fichas * TARIFA.valorFicha;
  const minutos = duracionS / 60;

  const total = (factor: number) => {
    const espera = minutos * factor * TARIFA.esperaPorMinuto;
    const base = TARIFA.bajadaBandera + porDistancia + espera;
    return { espera, total: base * (nocturna ? 1 + TARIFA.nocturna.recargo : 1) };
  };

  const tipico = total(transito.tipico);
  const minimo = total(Math.max(0, transito.tipico - 0.1));
  const maximo = total(transito.alto);

  const desglose: Desglose[] = [
    { concepto: "Bajada de bandera", detalle: "Importe fijo inicial", importe: TARIFA.bajadaBandera },
    {
      concepto: "Recorrido",
      detalle: `${fichas} fichas (1 cada ${TARIFA.metrosPorFicha} m)`,
      importe: porDistancia,
    },
    {
      concepto: "Espera estimada",
      detalle: `≈ ${Math.round(minutos * transito.tipico)} min detenido · ${transito.etiqueta.toLowerCase()}`,
      importe: Math.round(tipico.espera),
    },
  ];
  if (nocturna) {
    const sub = TARIFA.bajadaBandera + porDistancia + tipico.espera;
    desglose.push({
      concepto: "Tarifa nocturna",
      detalle: `+${Math.round(TARIFA.nocturna.recargo * 100)} % de ${TARIFA.nocturna.desde} a ${TARIFA.nocturna.hasta} h`,
      importe: Math.round(sub * TARIFA.nocturna.recargo),
    });
  }

  return {
    estimado: redondear(tipico.total),
    minimo: redondear(minimo.total),
    maximo: Math.max(redondear(maximo.total), redondear(tipico.total) + TARIFA.redondeo),
    nocturna,
    transito: transito.etiqueta,
    desglose,
    vigente: TARIFA.vigente,
    fuente: TARIFA.fuente,
  };
}

export const pesos = (n: number) =>
  new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 }).format(n);
