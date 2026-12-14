import { NextResponse, type NextRequest } from "next/server";
import { connection } from "next/server";
import { ErrorCotizacion } from "@/lib/cotizar";
import { compararCobro, guardarReporte, listarTaxis, normalizarLicencia, resumenReportes } from "@/lib/taxis";
import type { Lugar } from "@/lib/tipos";

// TODO(producción): GET detrás del SSO del panel, y límite de pedidos por IP en POST.
export async function GET(req: NextRequest) {
  await connection();
  const dias = Math.min(365, Math.max(1, Number(req.nextUrl.searchParams.get("dias")) || 30));
  return NextResponse.json({ ...resumenReportes(dias), taxis: listarTaxis() });
}

/**
 * Compara lo cobrado con la estimación. Con `enviar: true` además guarda el reporte
 * (solo si el importe supera lo esperable: no se guardan reportes de viajes normales).
 */
export async function POST(req: NextRequest) {
  const b = (await req.json().catch(() => null)) as { licencia?: string; origen?: Lugar | string; destino?: Lugar | string; cuando?: string; cobrado?: number; comentario?: string; enviar?: boolean } | null;
  const cobrado = Number(b?.cobrado);
  const licencia = normalizarLicencia(String(b?.licencia ?? ""));
  if (!b?.origen || !b.destino || !Number.isFinite(cobrado) || cobrado < 500 || cobrado > 2_000_000) {
    return NextResponse.json({ error: "datos_incompletos", mensaje: "Indicá desde dónde, hasta dónde y cuánto te cobraron." }, { status: 400 });
  }
  try {
    const comparacion = await compararCobro({ origen: b.origen, destino: b.destino, cuando: typeof b.cuando === "string" ? b.cuando : null, cobrado });
    let reporte: number | null = null;
    if (b.enviar && licencia && comparacion.veredicto !== "normal") {
      reporte = guardarReporte({ licencia, cobrado, comentario: typeof b.comentario === "string" ? b.comentario : undefined, comparacion });
    }
    const { cotizacion, ...resto } = comparacion;
    return NextResponse.json({ ...resto, reporte, origen: cotizacion.origen, destino: cotizacion.destino, distanciaM: cotizacion.distanciaM, vigente: cotizacion.tarifa.vigente });
  } catch (e) {
    if (e instanceof ErrorCotizacion) return NextResponse.json({ error: e.codigo, mensaje: e.message }, { status: 422 });
    console.error("Error al comparar cobro:", e);
    return NextResponse.json({ error: "interno", mensaje: "No pudimos hacer la comparación. Probá de nuevo." }, { status: 500 });
  }
}
