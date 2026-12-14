import { NextResponse, type NextRequest } from "next/server";
import { connection } from "next/server";
import { dentroDelArea } from "@/config/ciudad";
import { crearQR, listarQR } from "@/lib/db";

export async function GET() {
  await connection();
  return NextResponse.json({ puntos: listarQR() });
}

// TODO(producción): proteger con el SSO de Ciudad Digital (como CIMBA) antes de publicar el panel.
export async function POST(req: NextRequest) {
  const b = (await req.json().catch(() => null)) as { nombre?: string; tipo?: string; lat?: number; lng?: number } | null;
  const nombre = typeof b?.nombre === "string" ? b.nombre.trim().slice(0, 80) : "";
  const lat = Number(b?.lat);
  const lng = Number(b?.lng);
  if (nombre.length < 3 || !Number.isFinite(lat) || !Number.isFinite(lng) || !dentroDelArea(lat, lng)) {
    return NextResponse.json({ error: "datos_incompletos", mensaje: "Hace falta un nombre y un punto dentro de la ciudad." }, { status: 400 });
  }
  const tipo = typeof b?.tipo === "string" ? b.tipo.slice(0, 30) : "parada";
  return NextResponse.json({ punto: crearQR({ nombre, tipo, lat, lng }) }, { status: 201 });
}
