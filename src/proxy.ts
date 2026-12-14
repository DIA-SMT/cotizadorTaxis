import { NextResponse, type NextRequest } from "next/server";
import { COOKIE_SESION, credenciales, leerSesion } from "@/lib/sesion";

/**
 * Candado del panel municipal: exige sesión iniciada (ver src/lib/sesion.ts y /acceso).
 * Protege /panel y las APIs que solo usa el panel. El cotizador, los QR y la API de cotización son públicos.
 *
 * Sin PANEL_USUARIO / PANEL_CLAVE: en desarrollo queda abierto; en producción el panel responde 503
 * (nunca abierto por descuido).
 */
export async function proxy(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  // /api/reportes: el POST es del pasajero (público); solo el listado es del panel.
  if (pathname === "/api/reportes" && req.method !== "GET") return NextResponse.next();

  if (!credenciales()) {
    if (process.env.NODE_ENV !== "production") return NextResponse.next();
    return new NextResponse("Panel sin configurar: faltan PANEL_USUARIO y PANEL_CLAVE.", { status: 503 });
  }
  if (await leerSesion(req.cookies.get(COOKIE_SESION)?.value)) return NextResponse.next();

  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "sin_sesion", mensaje: "Iniciá sesión para usar el panel." }, { status: 401 });
  }
  const acceso = new URL("/acceso", req.url);
  acceso.searchParams.set("volver", pathname + search);
  return NextResponse.redirect(acceso);
}

export const config = {
  matcher: ["/panel/:path*", "/api/demanda", "/api/insights", "/api/qr", "/api/reportes"],
};
