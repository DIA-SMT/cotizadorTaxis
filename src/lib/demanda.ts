import "server-only";
import { zonaDe } from "@/config/ciudad";
import { db, listarQR } from "./db";

export type FiltroDemanda = { dias: number; horaDesde: number; horaHasta: number; capa: "origen" | "destino" | "escaneo" };

type Fila = { tipo: string; hora: number; canal: string; qr: string | null; o_lat: number | null; o_lng: number | null; d_lat: number | null; d_lng: number | null; distancia_m: number | null; precio: number | null; demo: number };

export function leerFiltro(sp: URLSearchParams): FiltroDemanda {
  const n = (k: string, def: number, min: number, max: number) => {
    const v = Number(sp.get(k));
    return sp.get(k) != null && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : def;
  };
  const capa = sp.get("capa");
  return {
    dias: n("dias", 30, 1, 365),
    horaDesde: n("desde", 0, 0, 23),
    horaHasta: n("hasta", 23, 0, 23),
    capa: capa === "destino" || capa === "escaneo" ? capa : "origen",
  };
}

export function resumenDemanda(f: FiltroDemanda) {
  const desde = new Date(Date.now() - f.dias * 86_400_000).toISOString();
  const todas = db().prepare(`SELECT tipo, hora, canal, qr, o_lat, o_lng, d_lat, d_lng, distancia_m, precio, demo FROM eventos WHERE ts >= ?`).all(desde) as unknown as Fila[];

  const enFranja = (h: number) => (f.horaDesde <= f.horaHasta ? h >= f.horaDesde && h <= f.horaHasta : h >= f.horaDesde || h <= f.horaHasta);
  const filas = todas.filter((e) => enFranja(e.hora));
  const cotizaciones = filas.filter((e) => e.tipo === "cotizacion");
  const escaneos = filas.filter((e) => e.tipo === "escaneo");

  // Puntos del mapa de calor, agrupados por celda (~110 m) con peso.
  const celdas = new Map<string, { lat: number; lng: number; n: number }>();
  const sumar = (lat: number | null, lng: number | null) => {
    if (lat == null || lng == null) return;
    const k = `${lat},${lng}`;
    const c = celdas.get(k);
    if (c) c.n++;
    else celdas.set(k, { lat, lng, n: 1 });
  };
  if (f.capa === "origen") cotizaciones.forEach((e) => sumar(e.o_lat, e.o_lng));
  else if (f.capa === "destino") cotizaciones.forEach((e) => sumar(e.d_lat, e.d_lng));
  else escaneos.forEach((e) => sumar(e.o_lat, e.o_lng));

  const puntos: GeoJSON.FeatureCollection<GeoJSON.Point, { n: number }> = {
    type: "FeatureCollection",
    features: [...celdas.values()].map((c) => ({
      type: "Feature",
      properties: { n: c.n },
      geometry: { type: "Point", coordinates: [c.lng, c.lat] },
    })),
  };

  // Distribución horaria: siempre sobre las 24 h (sin el filtro de franja) para dar contexto.
  const porHora = Array.from({ length: 24 }, (_, hora) => ({ hora, cotizaciones: 0, escaneos: 0 }));
  for (const e of todas) {
    if (e.tipo === "cotizacion") porHora[e.hora].cotizaciones++;
    else porHora[e.hora].escaneos++;
  }

  const corredores = new Map<string, { origen: string; destino: string; n: number; suma: number }>();
  for (const e of cotizaciones) {
    if (e.o_lat == null || e.o_lng == null || e.d_lat == null || e.d_lng == null) continue;
    const o = zonaDe(e.o_lat, e.o_lng);
    const d = zonaDe(e.d_lat, e.d_lng);
    if (o === d) continue;
    const k = `${o}→${d}`;
    const c = corredores.get(k) ?? { origen: o, destino: d, n: 0, suma: 0 };
    c.n++;
    c.suma += e.precio ?? 0;
    corredores.set(k, c);
  }

  const canales: Record<string, number> = {};
  for (const e of cotizaciones) canales[e.canal] = (canales[e.canal] ?? 0) + 1;

  const prom = (xs: number[]) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : 0);
  const porQR = new Map<string, { escaneos: number; cotizaciones: number }>();
  for (const e of filas) {
    if (!e.qr) continue;
    const q = porQR.get(e.qr) ?? { escaneos: 0, cotizaciones: 0 };
    if (e.tipo === "escaneo") q.escaneos++;
    else q.cotizaciones++;
    porQR.set(e.qr, q);
  }
  const puntosQR = listarQR().map((p) => ({ ...p, escaneos: porQR.get(p.codigo)?.escaneos ?? 0, cotizaciones: porQR.get(p.codigo)?.cotizaciones ?? 0 }));
  puntosQR.sort((a, b) => b.escaneos - a.escaneos);

  return {
    filtro: f,
    hayDemo: todas.some((e) => e.demo === 1),
    kpis: {
      cotizaciones: cotizaciones.length,
      escaneos: escaneos.length,
      conversionQR: escaneos.length ? Math.round((cotizaciones.filter((e) => e.qr).length / escaneos.length) * 100) : 0,
      precioPromedio: prom(cotizaciones.map((e) => e.precio ?? 0).filter(Boolean)),
      distanciaPromedioM: prom(cotizaciones.map((e) => e.distancia_m ?? 0).filter(Boolean)),
    },
    porHora,
    corredores: [...corredores.values()]
      .sort((a, b) => b.n - a.n)
      .slice(0, 6)
      .map((c) => ({ origen: c.origen, destino: c.destino, consultas: c.n, precioPromedio: Math.round(c.suma / c.n) })),
    canales,
    puntosQR,
    puntos,
  };
}
