import "server-only";

/**
 * IA por OpenRouter, mismo patrón que PagTurismo-IA: fetch directo, solo servidor,
 * lista de modelos con respaldo y razonamiento bajo.
 *
 * Regla del proyecto: la IA interpreta y redacta; NUNCA calcula precios.
 * Los importes salen siempre de src/lib/tarifa.ts.
 */

const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";
const MODELOS_IA = ["anthropic/claude-haiku-5.5", "google/gemini-3.5-flash"];

export const iaConfigurada = () => Boolean(process.env.OPENROUTER_API_KEY);

function modelos(): string[] {
  const m = process.env.OPENROUTER_MODEL?.trim();
  return [...new Set([...(m ? [m] : []), ...MODELOS_IA])];
}

type Mensaje = { role: "system" | "user" | "assistant"; content: string };

export async function pedirIA(
  mensajes: Mensaje[],
  o: { json?: boolean; maxTokens?: number; temperatura?: number; esperaMs?: number } = {},
): Promise<string | null> {
  const clave = process.env.OPENROUTER_API_KEY;
  if (!clave) return null;
  for (const modelo of modelos()) {
    const control = new AbortController();
    const reloj = setTimeout(() => control.abort(), o.esperaMs ?? 25_000);
    try {
      const r = await fetch(OPENROUTER_URL, {
        method: "POST",
        signal: control.signal,
        headers: { Authorization: `Bearer ${clave}`, "Content-Type": "application/json", "X-Title": "taxIA" },
        body: JSON.stringify({
          model: modelo,
          reasoning: { effort: "low" },
          messages: mensajes,
          max_tokens: o.maxTokens ?? 600,
          temperature: o.temperatura ?? 0.2,
          ...(o.json ? { response_format: { type: "json_object" } } : {}),
        }),
      });
      if (!r.ok) {
        console.error(`taxIA IA: ${modelo} respondió ${r.status}.`);
        if (r.status === 401 || r.status === 402) return null;
        continue;
      }
      const j = (await r.json()) as { choices?: { message?: { content?: string | null } }[] };
      const texto = j.choices?.[0]?.message?.content?.trim();
      if (texto) return texto;
    } catch (e) {
      console.error(`taxIA IA: ${modelo} no respondió.`, e instanceof Error ? e.message : e);
      if (control.signal.aborted) return null;
    } finally {
      clearTimeout(reloj);
    }
  }
  return null;
}

export type ViajeInterpretado = { origen: string | null; destino: string | null; hora: string | null; via: "ia" | "reglas" };

const SISTEMA_INTERPRETE = `Sos el intérprete del cotizador de taxis de San Miguel de Tucumán.
Recibís una frase de una persona que quiere saber cuánto cuesta un viaje y devolvés SOLO un JSON:
{"origen": string|null, "destino": string|null, "hora": "HH:mm"|null}

Reglas:
- "origen" y "destino": el lugar tal como sirve para buscarlo en un mapa de la ciudad (calle y altura, esquina "Calle1 y Calle2", o nombre del lugar). Sin la ciudad ni la provincia. Expandí apodos locales obvios ("la terminal" → "Terminal de Ómnibus", "el Padilla" → "Hospital Padilla", "la Quinta" → "Quinta Agronómica").
- Si la persona dice "acá", "donde estoy", "mi ubicación" o no dice desde dónde, origen = null.
- "hora": solo si menciona un horario ("a las 11 de la noche" → "23:00", "a la siesta" → "14:00", "a la madrugada" → "03:00"). "ahora", "ya" o nada → null.
- No inventes lugares. No calcules precios. No agregues texto fuera del JSON.`;

/** Convierte una frase libre en origen / destino / hora. Sin clave de IA, usa reglas simples. */
export async function interpretarViaje(texto: string, origenQR?: string): Promise<ViajeInterpretado> {
  const frase = texto.trim().slice(0, 300);
  const crudo = await pedirIA(
    [
      { role: "system", content: SISTEMA_INTERPRETE },
      { role: "user", content: origenQR ? `(La persona está parada en: ${origenQR})\n${frase}` : frase },
    ],
    { json: true, maxTokens: 200, temperatura: 0 },
  );
  if (crudo) {
    try {
      const j = JSON.parse(crudo.replace(/^```(?:json)?|```$/g, "").trim()) as Record<string, unknown>;
      const t = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim().slice(0, 120) : null);
      const hora = t(j.hora);
      return { origen: t(j.origen), destino: t(j.destino), hora: hora && /^\d{1,2}:\d{2}$/.test(hora) ? hora : null, via: "ia" };
    } catch {
      /* sigue con reglas */
    }
  }
  return { ...interpretarConReglas(frase), via: "reglas" };
}

// Modelos que escuchan audio. Sin "reasoning": con respuestas tan cortas solo agrega demora.
const MODELOS_AUDIO = ["google/gemini-3.5-flash-lite", "google/gemini-3.8-flash"];

/** Lo mismo que interpretarViaje, pero a partir de un audio (WAV en base64). Devuelve también lo que se entendió. */
export async function interpretarAudio(wavBase64: string, origenQR?: string): Promise<(ViajeInterpretado & { transcripcion: string }) | null> {
  const clave = process.env.OPENROUTER_API_KEY;
  if (!clave) return null;
  const sistema =
    SISTEMA_INTERPRETE.replace("Recibís una frase de una persona", "Recibís un audio de una persona").replace(
      '{"origen": string|null, "destino": string|null, "hora": "HH:mm"|null}',
      '{"transcripcion": string, "origen": string|null, "destino": string|null, "hora": "HH:mm"|null}',
    ) + '\n- "transcripcion": lo que dijo la persona, textual. Si no se entiende o no hay voz, transcripcion = "" y el resto null.';
  for (const modelo of MODELOS_AUDIO) {
    const control = new AbortController();
    const reloj = setTimeout(() => control.abort(), 20_000);
    try {
      const r = await fetch(OPENROUTER_URL, {
        method: "POST",
        signal: control.signal,
        headers: { Authorization: `Bearer ${clave}`, "Content-Type": "application/json", "X-Title": "taxIA" },
        body: JSON.stringify({
          model: modelo,
          temperature: 0,
          max_tokens: 300,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: sistema },
            {
              role: "user",
              content: [
                ...(origenQR ? [{ type: "text", text: `(La persona está parada en: ${origenQR})` }] : []),
                { type: "input_audio", input_audio: { data: wavBase64, format: "wav" } },
              ],
            },
          ],
        }),
      });
      if (!r.ok) {
        console.error(`taxIA IA (audio): ${modelo} respondió ${r.status}.`);
        if (r.status === 401 || r.status === 402) return null;
        continue;
      }
      const j = (await r.json()) as { choices?: { message?: { content?: string | null } }[] };
      const crudo = j.choices?.[0]?.message?.content?.trim();
      if (!crudo) continue;
      const d = JSON.parse(crudo.replace(/^```(?:json)?|```$/g, "").trim()) as Record<string, unknown>;
      const t = (v: unknown, max = 120) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);
      const hora = t(d.hora);
      return { transcripcion: t(d.transcripcion, 300) ?? "", origen: t(d.origen), destino: t(d.destino), hora: hora && /^\d{1,2}:\d{2}$/.test(hora) ? hora : null, via: "ia" };
    } catch (e) {
      console.error(`taxIA IA (audio): ${modelo} falló.`, e instanceof Error ? e.message : e);
    } finally {
      clearTimeout(reloj);
    }
  }
  return null;
}

export function interpretarConReglas(frase: string): Omit<ViajeInterpretado, "via"> {
  let s = " " + frase.replace(/[¿?¡!.]/g, " ").replace(/\s+/g, " ").trim() + " ";
  let hora: string | null = null;
  const h = /\ba las? (\d{1,2})(?:[:.](\d{2}))?(?:\s*(?:hs|h|horas))?(\s+de la (?:noche|tarde|ma[ñn]ana|madrugada))?/i.exec(s);
  if (h) {
    let hh = Number(h[1]);
    const franja = (h[3] ?? "").toLowerCase();
    if (/noche|tarde/.test(franja) && hh < 12) hh += 12;
    if (hh <= 23) hora = `${String(hh).padStart(2, "0")}:${h[2] ?? "00"}`;
    s = s.replace(h[0], " ");
  }
  s = s.replace(/\b(cu[aá]nto (?:me )?(?:sale|cuesta|cobran|es)|quiero ir|necesito ir|un taxi|el taxi|en taxi|viaje|ir|hoy|ahora|esta noche|por favor)\b/gi, " ");
  const limpiar = (x?: string) => {
    const v = x?.replace(/\s+/g, " ").trim();
    return v && !/^(ac[aá]|aqu[ií]|mi ubicaci[oó]n|donde estoy)$/i.test(v) ? v : null;
  };
  const m = /\b(?:de|desde)(?:l| la| el)? (.+?) (?:a|al|hasta|hacia|para)(?: la| el| los| las)? (.+)$/i.exec(s);
  if (m) return { origen: limpiar(m[1]), destino: limpiar(m[2]), hora };
  const soloDestino = /\b(?:a|al|hasta|hacia|para)(?: la| el| los| las)? (.+)$/i.exec(s);
  return { origen: null, destino: limpiar(soloDestino ? soloDestino[1] : s), hora };
}

const SISTEMA_ANALISTA = `Sos analista de movilidad de la Municipalidad de San Miguel de Tucumán.
Recibís un resumen estadístico (JSON) de consultas de cotización de taxis y escaneos de códigos QR ubicados en la vía pública.
Escribí entre 3 y 5 hallazgos accionables para el área de Movilidad Urbana, en español rioplatense, claros y concretos.

Formato: una línea por hallazgo, empezando con "- ". Cada uno: qué se ve en los datos (con el número) y qué se podría hacer (reforzar una parada, mover o sumar un QR, coordinar con taxistas en una franja horaria, etc.).
Usá solo los datos recibidos; no inventes cifras, lugares ni causas. Si los datos son de demostración o son pocos, decilo en el primer hallazgo.
Recordá que son consultas de precio (intención de viaje), no viajes realizados. Sin títulos, sin markdown adicional, sin despedida.`;

export async function analizarDemanda(resumen: unknown): Promise<string[] | null> {
  const r = await pedirIA(
    [
      { role: "system", content: SISTEMA_ANALISTA },
      { role: "user", content: JSON.stringify(resumen) },
    ],
    { maxTokens: 700, temperatura: 0.3, esperaMs: 40_000 },
  );
  if (!r) return null;
  return r
    .split("\n")
    .map((l) => l.replace(/^[-•*]\s*/, "").replace(/\*\*/g, "").trim())
    .filter((l) => l.length > 10)
    .slice(0, 5);
}
