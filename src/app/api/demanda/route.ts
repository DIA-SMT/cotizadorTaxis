import { NextResponse, type NextRequest } from "next/server";
import { leerFiltro, resumenDemanda } from "@/lib/demanda";

export async function GET(req: NextRequest) {
  return NextResponse.json(resumenDemanda(leerFiltro(req.nextUrl.searchParams)));
}
