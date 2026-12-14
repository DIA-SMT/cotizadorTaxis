import { NextResponse, connection } from "next/server";
import { TARIFA } from "@/config/tarifa";
import { horaLocal } from "@/lib/tarifa";
import type { TarifaReloj } from "@/lib/reloj";

/** Valores de la tarifa para el reloj de «Seguir mi viaje» (el navegador no ve las variables del servidor). */
export async function GET() {
  await connection();
  const t: TarifaReloj = {
    bajadaBandera: TARIFA.bajadaBandera,
    metrosPorFicha: TARIFA.metrosPorFicha,
    valorFicha: TARIFA.valorFicha,
    esperaPorMinuto: TARIFA.esperaPorMinuto,
    nocturna: TARIFA.nocturna,
    redondeo: TARIFA.redondeo,
    vigente: TARIFA.vigente,
  };
  return NextResponse.json({ tarifa: t, hora: horaLocal(new Date()).hora });
}
