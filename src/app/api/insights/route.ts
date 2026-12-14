import { NextResponse, type NextRequest } from "next/server";
import { leerFiltro, resumenDemanda } from "@/lib/demanda";
import { analizarDemanda, iaConfigurada } from "@/lib/ia";

/** Lectura de la demanda hecha por IA, a partir del resumen estadístico (nunca de datos crudos). */
export async function POST(req: NextRequest) {
  if (!iaConfigurada()) {
    return NextResponse.json({ error: "sin_ia", mensaje: "Falta configurar OPENROUTER_API_KEY en .env.local para activar el análisis con IA." }, { status: 503 });
  }
  const r = resumenDemanda(leerFiltro(req.nextUrl.searchParams));
  const pico = [...r.porHora].sort((a, b) => b.cotizaciones - a.cotizaciones).slice(0, 4);
  const hallazgos = await analizarDemanda({
    periodoDias: r.filtro.dias,
    franjaHoraria: `${r.filtro.horaDesde} a ${r.filtro.horaHasta} h`,
    datosDeDemostracion: r.hayDemo,
    totales: r.kpis,
    horasConMasConsultas: pico,
    consultasPorHora: r.porHora.map((h) => h.cotizaciones),
    corredoresMasConsultados: r.corredores,
    consultasPorCanal: r.canales,
    puntosQR: r.puntosQR.map((p) => ({ nombre: p.nombre, tipo: p.tipo, escaneos: p.escaneos, cotizaciones: p.cotizaciones })),
  });
  if (!hallazgos?.length) return NextResponse.json({ error: "ia_sin_respuesta", mensaje: "La IA no respondió. Probá de nuevo." }, { status: 502 });
  return NextResponse.json({ hallazgos });
}
