import "server-only";
import { CIUDAD, LUGARES, dentroDelArea } from "@/config/ciudad";
import type { Coord, Lugar } from "./tipos";

const PHOTON = process.env.GEOCODER_URL ?? "https://photon.komoot.io";
const OSRM = process.env.OSRM_URL ?? "https://router.project-osrm.org";
const UA = { "User-Agent": process.env.TAXI_USER_AGENT ?? "taxi-smt/0.1 (cotizador municipal)" };

export const normalizar = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

export function distanciaRecta(a: Coord, b: Coord): number {
  const R = 6371000;
  const rad = (x: number) => (x * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

function buscarLocales(q: string): Lugar[] {
  const n = normalizar(q.replace(/^(el|la|los|las)\s+/i, ""));
  if (n.length < 3) return [];
  const exactos: Lugar[] = [];
  const parciales: Lugar[] = [];
  for (const l of LUGARES) {
    const claves = [normalizar(l.nombre), ...l.alias.map(normalizar)];
    const lugar: Lugar = { nombre: l.nombre, detalle: l.detalle, lat: l.lat, lng: l.lng, fuente: "local" };
    if (claves.some((c) => c === n)) exactos.push(lugar);
    else if (claves.some((c) => c.includes(n) || (n.length > 5 && n.includes(c) && c.length > 5))) parciales.push(lugar);
  }
  return [...exactos, ...parciales];
}

const cache = new Map<string, { t: number; v: Lugar[] }>();
const CACHE_MS = 6 * 60 * 60 * 1000;

type PhotonFeature = {
  geometry: { coordinates: [number, number] };
  properties: { name?: string; street?: string; housenumber?: string; locality?: string; district?: string; city?: string; type?: string };
};

function aLugar(f: PhotonFeature, fuente: Lugar["fuente"] = "busqueda"): Lugar {
  const p = f.properties;
  const calle = p.street ? `${p.street}${p.housenumber ? " " + p.housenumber : ""}` : undefined;
  const propio = p.name && !/^[A-Z]?\d{4}[A-Z]{0,3}$/.test(p.name.trim()) ? p.name : undefined;
  const nombre = propio ?? calle ?? p.locality ?? p.district ?? "Punto en el mapa";
  const detalle = [propio && calle ? calle : null, p.locality ?? p.district, p.city !== CIUDAD.nombre ? p.city : null]
    .filter(Boolean)
    .join(" · ");
  return { nombre, detalle: detalle || undefined, lng: f.geometry.coordinates[0], lat: f.geometry.coordinates[1], fuente };
}

async function buscarRemotos(q: string, limite: number): Promise<Lugar[]> {
  const clave = normalizar(q);
  const c = cache.get(clave);
  if (c && Date.now() - c.t < CACHE_MS) return c.v;
  // "Mendoza y Maipú" → Photon entiende mejor "Mendoza & Maipú"… pero no siempre: se prueba tal cual.
  const url = `${PHOTON}/api/?q=${encodeURIComponent(q)}&lat=${CIUDAD.centro.lat}&lon=${CIUDAD.centro.lng}&limit=${limite}&bbox=${CIUDAD.bbox.join(",")}`;
  try {
    const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(6000) });
    if (!r.ok) return [];
    const j = (await r.json()) as { features?: PhotonFeature[] };
    const v = (j.features ?? []).map((f) => aLugar(f)).filter((l) => dentroDelArea(l.lat, l.lng));
    cache.set(clave, { t: Date.now(), v });
    if (cache.size > 2000) cache.delete(cache.keys().next().value!);
    return v;
  } catch {
    return [];
  }
}

/** Sugerencias para autocompletar: primero los lugares conocidos, después el geocodificador. */
export async function buscarLugares(q: string, limite = 6): Promise<Lugar[]> {
  const texto = q.trim();
  if (texto.length < 3) return [];
  const locales = buscarLocales(texto);
  const remotos = locales.length >= limite ? [] : await buscarRemotos(texto, limite);
  const vistos = new Set<string>();
  return [...locales, ...remotos]
    .filter((l) => {
      const k = `${l.lat.toFixed(4)},${l.lng.toFixed(4)}`;
      if (vistos.has(k)) return false;
      vistos.add(k);
      return true;
    })
    .slice(0, limite);
}

/** Convierte un texto libre ("la terminal", "Av. Mate de Luna 2500") en un lugar; null si no se encuentra. */
export async function resolverLugar(texto: string): Promise<Lugar | null> {
  const coords = /^\s*(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)\s*$/.exec(texto);
  if (coords) {
    const lat = Number(coords[1]);
    const lng = Number(coords[2]);
    return dentroDelArea(lat, lng) ? ((await nombrarPunto({ lat, lng })) ?? { nombre: "Punto en el mapa", lat, lng, fuente: "mapa" }) : null;
  }
  const r = await buscarLugares(texto, 3);
  return r[0] ?? null;
}

/** Geocodificación inversa: le pone nombre a un punto tocado en el mapa o a la ubicación del GPS. */
export async function nombrarPunto(c: Coord): Promise<Lugar | null> {
  const cerca = LUGARES.find((l) => distanciaRecta(l, c) < 90);
  if (cerca) return { nombre: cerca.nombre, detalle: cerca.detalle, lat: c.lat, lng: c.lng, fuente: "mapa" };
  try {
    const r = await fetch(`${PHOTON}/reverse?lat=${c.lat}&lon=${c.lng}`, { headers: UA, signal: AbortSignal.timeout(5000) });
    if (!r.ok) return null;
    const j = (await r.json()) as { features?: PhotonFeature[] };
    const f = j.features?.[0];
    if (!f) return null;
    return { ...aLugar(f, "mapa"), lat: c.lat, lng: c.lng };
  } catch {
    return null;
  }
}

/** OSRM calcula el tiempo con calles libres; en ciudad (semáforos, tránsito) se tarda bastante más. Calibrable con datos reales. */
const FACTOR_TIEMPO_URBANO = Number(process.env.TAXI_FACTOR_TIEMPO ?? 1.6);

export type Ruta = { distanciaM: number; duracionS: number; geometria: GeoJSON.LineString; aproximada: boolean };

/**
 * Recorrido en auto entre dos puntos. Usa OSRM; si no responde, estima con línea recta × 1,35
 * (y lo avisa con `aproximada`). El servidor público de OSRM es solo para pruebas:
 * en producción hay que apuntar OSRM_URL a una instancia propia.
 */
export async function calcularRuta(a: Coord, b: Coord): Promise<Ruta> {
  try {
    const url = `${OSRM}/route/v1/driving/${a.lng},${a.lat};${b.lng},${b.lat}?overview=full&geometries=geojson`;
    const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(8000) });
    if (r.ok) {
      const j = (await r.json()) as { code: string; routes?: { distance: number; duration: number; geometry: GeoJSON.LineString }[] };
      const ruta = j.routes?.[0];
      if (j.code === "Ok" && ruta) {
        return { distanciaM: ruta.distance, duracionS: ruta.duration * FACTOR_TIEMPO_URBANO, geometria: ruta.geometry, aproximada: false };
      }
    }
  } catch {
    /* cae a la estimación */
  }
  const distanciaM = distanciaRecta(a, b) * 1.35;
  return {
    distanciaM,
    duracionS: distanciaM / 6.5, // ≈ 23 km/h promedio urbano
    geometria: { type: "LineString", coordinates: [[a.lng, a.lat], [b.lng, b.lat]] },
    aproximada: true,
  };
}
