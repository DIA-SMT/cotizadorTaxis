import type { Coord } from "@/lib/tipos";
import datos from "./paradas.json";

/**
 * Paradas oficiales de taxi: Anexo 1 «Nómina de paradas de taxis» (52 paradas, 228 unidades).
 * El anexo trae calle, altura, esquina e intersección; las coordenadas se calcularon cruzando
 * ambas calles en OpenStreetMap y corriendo el punto unos metros hacia la esquina indicada.
 * Conviene validarlas en la calle antes de imprimir los QR.
 */
export type Parada = Coord & {
  id: number;
  codigo: string;
  nombre: string;
  calle: string;
  altura: number;
  interseccion: string;
  esquina: string;
  circulacion: string;
  unidades: number;
  cajonM: number;
};

export const PARADAS = datos as Parada[];

const metros = (a: Coord, b: Coord) => Math.hypot((a.lat - b.lat) * 111_320, (a.lng - b.lng) * 111_320 * Math.cos((a.lat * Math.PI) / 180));

/** La parada oficial más cercana a un punto, si hay alguna a distancia caminable. */
export function paradaMasCercana(c: Coord, maxM = 600): (Parada & { metros: number }) | null {
  let mejor: (Parada & { metros: number }) | null = null;
  for (const p of PARADAS) {
    const m = metros(c, p);
    if (m <= maxM && (!mejor || m < mejor.metros)) mejor = { ...p, metros: Math.round(m) };
  }
  return mejor;
}
