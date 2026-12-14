import { NextResponse, type NextRequest } from "next/server";
import { connection } from "next/server";
import { LUGARES } from "@/config/ciudad";
import { cotizar } from "@/lib/cotizar";
import { destinosFrecuentes, obtenerQR, registrarEvento } from "@/lib/db";
import { distanciaRecta, nombrarPunto } from "@/lib/geo";
import { horaLocal } from "@/lib/tarifa";
import type { Lugar } from "@/lib/tipos";

type Ctx = { params: Promise<{ codigo: string }> };
type Sugerido = { destino: Lugar; estimado: number; minutos: number; km: number };

const cache = new Map<string, { t: number; v: Sugerido[] }>();

/** Destinos sugeridos desde el punto: los más consultados ahí y, para completar, lugares clave de la ciudad. */
async function sugeridos(codigo: string, origen: Lugar): Promise<Sugerido[]> {
  const hora = horaLocal(new Date()).hora;
  const clave = `${codigo}:${hora}`;
  const c = cache.get(clave);
  if (c && Date.now() - c.t < 30 * 60_000) return c.v;

  const candidatos: Lugar[] = [];
  for (const d of destinosFrecuentes(codigo, 3)) {
    const l = (await nombrarPunto(d)) ?? null;
    if (l) candidatos.push(l);
  }
  for (const nombre of ["Terminal de Ómnibus", "Aeropuerto Benjamín Matienzo", "Plaza Independencia", "Hospital Padilla"]) {
    const l = LUGARES.find((x) => x.nombre === nombre)!;
    candidatos.push({ nombre: l.nombre, detalle: l.detalle, lat: l.lat, lng: l.lng, fuente: "local" });
  }
  const elegidos: Lugar[] = [];
  for (const l of candidatos) {
    if (distanciaRecta(l, origen) < 400) continue;
    if (elegidos.some((e) => e.nombre === l.nombre || distanciaRecta(e, l) < 200)) continue;
    elegidos.push(l);
    if (elegidos.length === 4) break;
  }
  const v = (
    await Promise.all(
      elegidos.map(async (destino) => {
        try {
          const q = await cotizar({ origen, destino, registrar: false });
          return { destino, estimado: q.tarifa.estimado, minutos: Math.round(q.duracionS / 60), km: Math.round(q.distanciaM / 100) / 10 };
        } catch {
          return null;
        }
      }),
    )
  ).filter((x): x is Sugerido => x !== null);
  cache.set(clave, { t: Date.now(), v });
  return v;
}

export async function GET(_req: NextRequest, { params }: Ctx) {
  await connection();
  const { codigo } = await params;
  const punto = obtenerQR(codigo);
  if (!punto || !punto.activo) return NextResponse.json({ error: "no_encontrado", mensaje: "Este código QR no está activo." }, { status: 404 });
  const origen: Lugar = { nombre: punto.nombre, lat: punto.lat, lng: punto.lng, fuente: "qr" };
  return NextResponse.json({ punto, sugeridos: await sugeridos(punto.codigo, origen) });
}

/** Registra el escaneo (una vez por apertura de la página). */
export async function POST(_req: NextRequest, { params }: Ctx) {
  const { codigo } = await params;
  const punto = obtenerQR(codigo);
  if (!punto || !punto.activo) return NextResponse.json({ error: "no_encontrado" }, { status: 404 });
  const l = horaLocal(new Date());
  registrarEvento({ tipo: "escaneo", hora: l.hora, dia: l.dia, canal: "qr", qr: punto.codigo, origen: punto });
  return NextResponse.json({ ok: true });
}
