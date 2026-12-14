import { NextResponse, type NextRequest } from "next/server";

/**
 * Candado del panel municipal (autenticación básica) hasta que se conecte el SSO de Ciudad Digital.
 * Protege /panel y las APIs que solo usa el panel. El cotizador, los QR y la API de cotización quedan públicos.
 *
 * Variables: PANEL_USUARIO (por defecto "movilidad") y PANEL_CLAVE.
 * Sin PANEL_CLAVE: en desarrollo queda abierto; en producción el panel responde 503 (nunca abierto por descuido).
 */
export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  // /api/reportes: el POST es del pasajero (público); solo el listado es del panel.
  if (pathname === "/api/reportes" && req.method !== "GET") return NextResponse.next();

  const clave = process.env.PANEL_CLAVE;
  if (!clave) {
    if (process.env.NODE_ENV !== "production") return NextResponse.next();
    return new NextResponse("Panel sin configurar: falta PANEL_CLAVE.", { status: 503 });
  }
  const usuario = process.env.PANEL_USUARIO ?? "movilidad";
  const cabecera = req.headers.get("authorization") ?? "";
  if (cabecera.startsWith("Basic ")) {
    try {
      const [u, ...resto] = atob(cabecera.slice(6)).split(":");
      if (u === usuario && resto.join(":") === clave) return NextResponse.next();
    } catch {
      /* credenciales mal formadas */
    }
  }
  return new NextResponse("Acceso restringido al personal municipal.", {
    status: 401,
    headers: { "WWW-Authenticate": 'Basic realm="Taxi SMT - Panel", charset="UTF-8"' },
  });
}

export const config = {
  matcher: ["/panel/:path*", "/api/demanda", "/api/insights", "/api/qr", "/api/reportes"],
};
