import { NextResponse, type NextRequest } from "next/server";
import { COOKIE_SESION, DURACION_S, crearSesion, credenciales, iguales, leerSesion } from "@/lib/sesion";

// Freno a la fuerza bruta: 5 intentos fallidos por IP cada 10 minutos (en memoria, alcanza para una instancia).
const INTENTOS = 5;
const VENTANA_MS = 10 * 60_000;
const fallos = new Map<string, { n: number; desde: number }>();

const ipDe = (req: NextRequest) => req.headers.get("x-real-ip") ?? req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "local";

export async function GET(req: NextRequest) {
  const usuario = await leerSesion(req.cookies.get(COOKIE_SESION)?.value);
  return NextResponse.json({ usuario });
}

export async function POST(req: NextRequest) {
  const cred = credenciales();
  if (!cred) return NextResponse.json({ mensaje: "El panel todavía no tiene credenciales configuradas." }, { status: 503 });

  const ip = ipDe(req);
  const f = fallos.get(ip);
  if (f && Date.now() - f.desde > VENTANA_MS) fallos.delete(ip);
  if ((fallos.get(ip)?.n ?? 0) >= INTENTOS) {
    return NextResponse.json({ mensaje: "Demasiados intentos. Esperá unos minutos y probá de nuevo." }, { status: 429 });
  }

  const b = (await req.json().catch(() => null)) as { mail?: string; clave?: string } | null;
  const mail = typeof b?.mail === "string" ? b.mail.trim().toLowerCase() : "";
  const clave = typeof b?.clave === "string" ? b.clave : "";
  // Se evalúan las dos comparaciones siempre, para no revelar cuál falló.
  const okMail = iguales(mail, cred.usuario);
  const okClave = iguales(clave, cred.clave);
  if (!okMail || !okClave) {
    const actual = fallos.get(ip) ?? { n: 0, desde: Date.now() };
    fallos.set(ip, { n: actual.n + 1, desde: actual.desde });
    if (fallos.size > 5000) fallos.clear();
    return NextResponse.json({ mensaje: "El mail o la contraseña no son correctos." }, { status: 401 });
  }
  fallos.delete(ip);

  const res = NextResponse.json({ usuario: cred.usuario });
  res.cookies.set(COOKIE_SESION, await crearSesion(cred.usuario), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: DURACION_S,
  });
  return res;
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(COOKIE_SESION);
  return res;
}
