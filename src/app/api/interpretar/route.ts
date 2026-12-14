import { NextResponse, type NextRequest } from "next/server";
import { interpretarViaje } from "@/lib/ia";

/** Convierte una frase libre ("de la terminal al aeropuerto a las 11 de la noche") en origen / destino / hora. */
export async function POST(req: NextRequest) {
  const b = (await req.json().catch(() => null)) as { texto?: string; origenQR?: string } | null;
  const texto = typeof b?.texto === "string" ? b.texto.trim() : "";
  if (texto.length < 3) return NextResponse.json({ error: "datos_incompletos", mensaje: "Contame a dónde querés ir." }, { status: 400 });
  return NextResponse.json(await interpretarViaje(texto, typeof b?.origenQR === "string" ? b.origenQR.slice(0, 120) : undefined));
}
