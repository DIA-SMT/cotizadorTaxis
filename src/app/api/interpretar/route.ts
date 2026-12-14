import { NextResponse, type NextRequest } from "next/server";
import { iaConfigurada, interpretarAudio, interpretarViaje } from "@/lib/ia";

const MAX_AUDIO_B64 = 1_400_000; // ~30 s de WAV mono a 16 kHz

/**
 * Convierte un pedido libre en origen / destino / hora. Acepta:
 *  - { texto }: una frase escrita ("de la terminal al aeropuerto a las 11 de la noche").
 *  - { audio }: lo mismo dicho en voz alta (WAV en base64). El audio no se guarda.
 */
export async function POST(req: NextRequest) {
  const b = (await req.json().catch(() => null)) as { texto?: string; audio?: string; origenQR?: string } | null;
  const origenQR = typeof b?.origenQR === "string" ? b.origenQR.slice(0, 120) : undefined;

  if (typeof b?.audio === "string" && b.audio.length > 0) {
    if (!iaConfigurada()) return NextResponse.json({ error: "sin_ia", mensaje: "Por ahora no podemos escuchar audios. Escribí tu viaje." }, { status: 503 });
    if (b.audio.length > MAX_AUDIO_B64 || !/^[A-Za-z0-9+/=]+$/.test(b.audio)) return NextResponse.json({ error: "audio_invalido", mensaje: "El audio es muy largo. Probá con un mensaje más corto." }, { status: 413 });
    const v = await interpretarAudio(b.audio, origenQR);
    if (!v) return NextResponse.json({ error: "no_entendido", mensaje: "No pudimos entender el audio. Probá de nuevo o escribilo." }, { status: 502 });
    return NextResponse.json(v);
  }

  const texto = typeof b?.texto === "string" ? b.texto.trim() : "";
  if (texto.length < 3) return NextResponse.json({ error: "datos_incompletos", mensaje: "Contame a dónde querés ir." }, { status: 400 });
  return NextResponse.json(await interpretarViaje(texto, origenQR));
}
