import { NextResponse, type NextRequest } from "next/server";
import { connection } from "next/server";
import { normalizarLicencia, obtenerTaxi } from "@/lib/taxis";

/** Estado de habilitación de un taxi por número de licencia. Solo vehículo y estado: sin datos de personas. */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ licencia: string }> }) {
  await connection();
  const { licencia } = await params;
  const taxi = obtenerTaxi(licencia);
  if (!taxi) return NextResponse.json({ error: "no_encontrado", licencia: normalizarLicencia(licencia) }, { status: 404 });
  return NextResponse.json({ taxi });
}
