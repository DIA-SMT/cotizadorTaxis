import "server-only";
import { DatabaseSync } from "node:sqlite";
import { mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { PARADAS } from "@/config/paradas";
import type { Canal, Coord, PuntoQR } from "./tipos";

/**
 * Almacenamiento del MVP: SQLite embebido de Node (node:sqlite), sin servicios externos.
 * El acceso está encapsulado acá para poder pasar a Postgres/PostGIS (como CIMBA) sin tocar el resto.
 *
 * Privacidad: de cada consulta solo se guarda origen/destino redondeados a ~110 m, hora y canal.
 * No se guarda IP, dispositivo ni ningún dato de la persona.
 */

const g = globalThis as unknown as { __taxiDb?: DatabaseSync };

export function db(): DatabaseSync {
  if (g.__taxiDb) return g.__taxiDb;
  const archivo = process.env.TAXI_DB ?? path.join(process.cwd(), "data", "taxi.db");
  mkdirSync(path.dirname(archivo), { recursive: true });
  const d = new DatabaseSync(archivo);
  d.exec(readFileSync(path.join(process.cwd(), "sql", "esquema.sql"), "utf8"));
  // Cada parada oficial es también un punto QR (códigos P01…P52), sin pisar lo que ya exista.
  const ins = d.prepare("INSERT OR IGNORE INTO qr_puntos (codigo, nombre, tipo, lat, lng) VALUES (?, ?, 'parada', ?, ?)");
  for (const p of PARADAS) ins.run(p.codigo, `Parada ${p.nombre}`, p.lat, p.lng);
  g.__taxiDb = d;
  return d;
}

/** ~110 m: suficiente para un mapa de calor, insuficiente para identificar un domicilio. */
const difuso = (n: number) => Math.round(n * 1000) / 1000;

export function registrarEvento(e: {
  tipo: "cotizacion" | "escaneo";
  hora: number;
  dia: number;
  canal: Canal;
  qr?: string | null;
  origen?: Coord;
  destino?: Coord;
  distanciaM?: number;
  precio?: number;
}): number {
  const r = db()
    .prepare(
      `INSERT INTO eventos (tipo, ts, hora, dia, canal, qr, o_lat, o_lng, d_lat, d_lng, distancia_m, precio)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      e.tipo,
      new Date().toISOString(),
      e.hora,
      e.dia,
      e.canal,
      e.qr ?? null,
      e.origen ? difuso(e.origen.lat) : null,
      e.origen ? difuso(e.origen.lng) : null,
      e.destino ? difuso(e.destino.lat) : null,
      e.destino ? difuso(e.destino.lng) : null,
      e.distanciaM != null ? Math.round(e.distanciaM) : null,
      e.precio ?? null,
    );
  return Number(r.lastInsertRowid);
}

type FilaQR = { codigo: string; nombre: string; tipo: string; lat: number; lng: number; activo: number; creado: string; escaneos?: number; cotizaciones?: number };

const aPunto = (f: FilaQR): PuntoQR => ({ ...f, activo: !!f.activo });

export function listarQR(): PuntoQR[] {
  const filas = db()
    .prepare(
      `SELECT p.*,
        (SELECT COUNT(*) FROM eventos e WHERE e.qr = p.codigo AND e.tipo = 'escaneo') AS escaneos,
        (SELECT COUNT(*) FROM eventos e WHERE e.qr = p.codigo AND e.tipo = 'cotizacion') AS cotizaciones
       FROM qr_puntos p ORDER BY escaneos DESC, p.nombre`,
    )
    .all() as unknown as FilaQR[];
  return filas.map(aPunto);
}

export function obtenerQR(codigo: string): PuntoQR | null {
  const f = db().prepare(`SELECT * FROM qr_puntos WHERE codigo = ?`).get(codigo.toUpperCase()) as unknown as FilaQR | undefined;
  return f ? aPunto(f) : null;
}

export function crearQR(p: { nombre: string; tipo: string; lat: number; lng: number }): PuntoQR {
  const letras = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  let codigo = "";
  do {
    codigo = Array.from({ length: 5 }, () => letras[Math.floor(Math.random() * letras.length)]).join("");
  } while (obtenerQR(codigo));
  db().prepare(`INSERT INTO qr_puntos (codigo, nombre, tipo, lat, lng) VALUES (?, ?, ?, ?, ?)`).run(codigo, p.nombre, p.tipo, p.lat, p.lng);
  return obtenerQR(codigo)!;
}

/** Destinos más consultados desde un punto QR (agrupados a ~110 m). */
export function destinosFrecuentes(codigo: string, limite = 4): (Coord & { veces: number })[] {
  return db()
    .prepare(
      `SELECT d_lat AS lat, d_lng AS lng, COUNT(*) AS veces FROM eventos
       WHERE qr = ? AND tipo = 'cotizacion' AND d_lat IS NOT NULL
       GROUP BY d_lat, d_lng ORDER BY veces DESC LIMIT ?`,
    )
    .all(codigo, limite) as unknown as (Coord & { veces: number })[];
}
