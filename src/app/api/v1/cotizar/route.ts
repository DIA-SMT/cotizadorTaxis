import { NextResponse, type NextRequest } from "next/server";
import { cotizar, ErrorCotizacion } from "@/lib/cotizar";
import type { Canal, Lugar } from "@/lib/tipos";

/**
 * API pública de cotización. La usan la web, los QR y Migue.
 *
 *   GET  /api/v1/cotizar?origen=la terminal&destino=aeropuerto&hora=23:00&canal=migue
 *   POST /api/v1/cotizar  { origen, destino, cuando?, canal?, qr? }
 *        origen / destino: texto libre  o  { nombre, lat, lng }
 *
 * Respuesta: la cotización completa + `texto` listo para pegar en un chat.
 */

const CANALES: Canal[] = ["web", "qr", "migue", "api"];
const canalDe = (v: unknown, def: Canal): Canal => (CANALES.includes(v as Canal) ? (v as Canal) : def);

async function responder(p: Parameters<typeof cotizar>[0], conRuta: boolean) {
  try {
    const c = await cotizar(p);
    return NextResponse.json(conRuta ? c : { ...c, geometria: undefined });
  } catch (e) {
    if (e instanceof ErrorCotizacion) {
      return NextResponse.json({ error: e.codigo, mensaje: e.message }, { status: e.codigo === "datos_incompletos" ? 400 : 422 });
    }
    console.error("Error al cotizar:", e);
    return NextResponse.json({ error: "interno", mensaje: "No pudimos calcular la cotización. Probá de nuevo en un momento." }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  return responder(
    {
      origen: sp.get("origen"),
      destino: sp.get("destino"),
      cuando: sp.get("hora") ?? sp.get("cuando"),
      canal: canalDe(sp.get("canal"), "api"),
    },
    sp.get("ruta") === "1",
  );
}

export async function POST(req: NextRequest) {
  const b = (await req.json().catch(() => null)) as { origen?: Lugar | string; destino?: Lugar | string; cuando?: string; canal?: string; qr?: string } | null;
  if (!b) return NextResponse.json({ error: "datos_incompletos", mensaje: "El cuerpo debe ser JSON." }, { status: 400 });
  return responder(
    {
      origen: b.origen,
      destino: b.destino,
      cuando: typeof b.cuando === "string" ? b.cuando : null,
      canal: canalDe(b.canal, "api"),
      qr: typeof b.qr === "string" ? b.qr.toUpperCase().slice(0, 8) : null,
    },
    true,
  );
}
