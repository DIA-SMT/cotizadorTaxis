import { NextResponse, type NextRequest } from "next/server";
import { TARIFA } from "@/config/tarifa";
import { db } from "@/lib/db";
import { importeDeViaje, veredictoDeViaje } from "@/lib/reloj";
import { horaLocal } from "@/lib/tarifa";
import { normalizarLicencia } from "@/lib/taxis";

const difuso = (n: number) => Math.round(n * 1000) / 1000;
const punto = (v: unknown) => {
  const p = v as { lat?: unknown; lng?: unknown } | null;
  return p && typeof p.lat === "number" && typeof p.lng === "number" && Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180 ? { lat: p.lat, lng: p.lng } : null;
};

/**
 * Cierre de un viaje seguido con el GPS del pasajero. Llega SOLO el resumen (distancia, espera,
 * duración y los extremos): el recorrido punto por punto nunca sale del celular.
 *  - Sin `cobrado`: guarda el resumen anónimo (extremos redondeados a ~110 m).
 *  - Con `cobrado`: devuelve la comparación y, con `reportar` y licencia, deja el reporte.
 * El importe se recalcula acá con la tarifa del servidor.
 * TODO(producción): límite de pedidos por IP.
 */
export async function POST(req: NextRequest) {
  const b = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const distanciaM = Number(b?.distanciaM);
  const esperaS = Number(b?.esperaS);
  const duracionS = Number(b?.duracionS);
  if (!(distanciaM >= 0 && distanciaM < 300_000) || !(esperaS >= 0 && esperaS <= 6 * 3600) || !(duracionS > 0 && duracionS <= 6 * 3600) || esperaS > duracionS + 60) {
    return NextResponse.json({ error: "datos_invalidos", mensaje: "No pudimos leer los datos del viaje." }, { status: 400 });
  }
  const origen = punto(b?.origen);
  const destino = punto(b?.destino);
  const licencia = normalizarLicencia(String(b?.licencia ?? ""));
  const local = horaLocal(new Date(Date.now() - duracionS * 1000));
  const calculado = importeDeViaje(TARIFA, distanciaM, esperaS, local.hora).total;

  if (b?.cobrado == null) {
    if (distanciaM < 300) return NextResponse.json({ calculado, guardado: false });
    db()
      .prepare(`INSERT INTO viajes (ts, hora, dia, licencia, o_lat, o_lng, d_lat, d_lng, distancia_m, espera_s, duracion_s, huecos, calculado) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(new Date().toISOString(), local.hora, local.dia, licencia || null, origen ? difuso(origen.lat) : null, origen ? difuso(origen.lng) : null, destino ? difuso(destino.lat) : null, destino ? difuso(destino.lng) : null, Math.round(distanciaM), Math.round(esperaS), Math.round(duracionS), Math.min(99, Math.max(0, Math.round(Number(b?.huecos) || 0))), calculado);
    return NextResponse.json({ calculado, guardado: true });
  }

  const cobrado = Number(b.cobrado);
  if (!(cobrado >= 500 && cobrado <= 2_000_000)) return NextResponse.json({ error: "datos_invalidos", mensaje: "Indicá cuánto te cobraron." }, { status: 400 });
  const veredicto = veredictoDeViaje(cobrado, calculado);
  let reporte: number | null = null;
  if (b.reportar === true && licencia && veredicto !== "normal" && distanciaM >= 300) {
    const min = Math.round(esperaS / 60);
    const nota = typeof b.comentario === "string" ? b.comentario.trim().slice(0, 300) : "";
    const r = db()
      .prepare(`INSERT INTO reportes (ts, licencia, hora, o_lat, o_lng, d_lat, d_lng, origen, destino, distancia_m, cobrado, estimado, maximo, comentario) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(new Date().toISOString(), licencia, local.hora, origen ? difuso(origen.lat) : null, origen ? difuso(origen.lng) : null, destino ? difuso(destino.lat) : null, destino ? difuso(destino.lng) : null, "Viaje seguido con GPS", null, Math.round(distanciaM), Math.round(cobrado), calculado, Math.round(calculado * 1.15), `[Viaje seguido con GPS · ${min} min de espera] ${nota}`.trim());
    reporte = Number(r.lastInsertRowid);
  }
  return NextResponse.json({ calculado, veredicto, diferencia: Math.round(cobrado - calculado), reporte });
}
