import "server-only";
import { cotizar } from "./cotizar";
import { db } from "./db";
import type { Lugar } from "./tipos";

/**
 * QR dentro del taxi: verificación de habilitación y reportes de cobro.
 *
 * MVP: el padrón es una tabla local. En producción `obtenerTaxi` debe consultar el padrón real
 * (base smt_movilidad_urbana, la misma que usa migue-node/taxihabilitado.js), siempre por
 * identificador y devolviendo solo vehículo y estado, sin datos de personas.
 */

export type Taxi = { licencia: string; patente: string; vehiculo: string; estado: "habilitado" | "vencido" | "suspendido"; vence: string | null; demo: boolean };

export const normalizarLicencia = (s: string) => s.replace(/\D/g, "").replace(/^0+/, "").slice(0, 6);

export function obtenerTaxi(licencia: string): Taxi | null {
  const l = normalizarLicencia(licencia);
  if (!l) return null;
  const f = db().prepare(`SELECT * FROM taxis WHERE licencia = ?`).get(l) as unknown as (Omit<Taxi, "demo"> & { demo: number }) | undefined;
  if (!f) return null;
  const vencido = f.estado === "habilitado" && f.vence != null && f.vence < new Date().toISOString().slice(0, 10);
  return { ...f, estado: vencido ? "vencido" : f.estado, demo: !!f.demo };
}

export function listarTaxis(): (Taxi & { reportes: number })[] {
  const filas = db()
    .prepare(`SELECT t.*, (SELECT COUNT(*) FROM reportes r WHERE r.licencia = t.licencia) AS reportes FROM taxis t ORDER BY reportes DESC, CAST(t.licencia AS INTEGER)`)
    .all() as unknown as (Omit<Taxi, "demo"> & { demo: number; reportes: number })[];
  return filas.map((f) => ({ ...f, demo: !!f.demo }));
}

export type Veredicto = "normal" | "algo_alto" | "muy_alto";

/** Tolerancia sobre el máximo estimado: el reloj real incluye esperas y desvíos que la estimación no ve. */
const TOLERANCIA = 1.1;
const MUY_ALTO = 1.35;

export async function compararCobro(p: { origen: Lugar | string; destino: Lugar | string; cuando?: string | null; cobrado: number }) {
  const c = await cotizar({ origen: p.origen, destino: p.destino, cuando: p.cuando, registrar: false });
  const { estimado, minimo, maximo } = c.tarifa;
  const veredicto: Veredicto = p.cobrado <= maximo * TOLERANCIA ? "normal" : p.cobrado <= maximo * MUY_ALTO ? "algo_alto" : "muy_alto";
  return {
    cotizacion: c,
    veredicto,
    diferencia: Math.max(0, p.cobrado - maximo),
    porcentaje: Math.round((p.cobrado / estimado - 1) * 100),
    estimado,
    minimo,
    maximo,
  };
}

const difuso = (n: number) => Math.round(n * 1000) / 1000;

export function guardarReporte(p: { licencia: string; cobrado: number; comentario?: string; comparacion: Awaited<ReturnType<typeof compararCobro>> }): number {
  const c = p.comparacion.cotizacion;
  const r = db()
    .prepare(
      `INSERT INTO reportes (ts, licencia, hora, o_lat, o_lng, d_lat, d_lng, origen, destino, distancia_m, cobrado, estimado, maximo, comentario)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      new Date().toISOString(),
      normalizarLicencia(p.licencia),
      c.cuando.hora,
      difuso(c.origen.lat),
      difuso(c.origen.lng),
      difuso(c.destino.lat),
      difuso(c.destino.lng),
      c.origen.nombre,
      c.destino.nombre,
      c.distanciaM,
      Math.round(p.cobrado),
      c.tarifa.estimado,
      c.tarifa.maximo,
      p.comentario?.trim().slice(0, 400) || null,
    );
  return Number(r.lastInsertRowid);
}

export type Reporte = { id: number; ts: string; licencia: string; hora: number; origen: string | null; destino: string | null; distancia_m: number | null; cobrado: number; estimado: number; maximo: number; comentario: string | null; demo: number };

export function resumenReportes(dias = 30) {
  const desde = new Date(Date.now() - dias * 86_400_000).toISOString();
  const filas = db().prepare(`SELECT id, ts, licencia, hora, origen, destino, distancia_m, cobrado, estimado, maximo, comentario, demo FROM reportes WHERE ts >= ? ORDER BY ts DESC`).all(desde) as unknown as Reporte[];
  const porLicencia = new Map<string, { licencia: string; reportes: number; exceso: number }>();
  for (const r of filas) {
    const l = porLicencia.get(r.licencia) ?? { licencia: r.licencia, reportes: 0, exceso: 0 };
    l.reportes++;
    l.exceso += r.cobrado / r.estimado - 1;
    porLicencia.set(r.licencia, l);
  }
  return {
    total: filas.length,
    hayDemo: filas.some((r) => r.demo === 1),
    excesoPromedio: filas.length ? Math.round((filas.reduce((a, r) => a + (r.cobrado / r.estimado - 1), 0) / filas.length) * 100) : 0,
    licencias: [...porLicencia.values()]
      .map((l) => ({ licencia: l.licencia, reportes: l.reportes, excesoPromedio: Math.round((l.exceso / l.reportes) * 100) }))
      .sort((a, b) => b.reportes - a.reportes)
      .slice(0, 6),
    recientes: filas.slice(0, 8).map((r) => ({ ...r, exceso: Math.round((r.cobrado / r.estimado - 1) * 100) })),
  };
}
