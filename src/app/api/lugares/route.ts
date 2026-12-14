import { NextResponse, type NextRequest } from "next/server";
import { dentroDelArea } from "@/config/ciudad";
import { buscarLugares, nombrarPunto } from "@/lib/geo";

/** Autocompletado (?q=) y geocodificación inversa (?lat=&lng=). */
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const q = sp.get("q");
  if (q) return NextResponse.json({ lugares: await buscarLugares(q.slice(0, 120)) });

  const lat = Number(sp.get("lat"));
  const lng = Number(sp.get("lng"));
  if (!sp.get("lat") || !Number.isFinite(lat) || !Number.isFinite(lng)) return NextResponse.json({ lugares: [] });
  if (!dentroDelArea(lat, lng)) {
    return NextResponse.json({ error: "fuera_de_area", mensaje: "Ese punto está fuera del Gran San Miguel de Tucumán." }, { status: 422 });
  }
  const lugar = (await nombrarPunto({ lat, lng })) ?? { nombre: "Punto en el mapa", lat, lng, fuente: "mapa" as const };
  return NextResponse.json({ lugar });
}
