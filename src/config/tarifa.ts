/**
 * Cuadro tarifario del servicio de taxis.
 *
 * ⚠️ LOS VALORES DE ABAJO SON DE DEMOSTRACIÓN. Antes de publicar hay que cargar
 * los de la ordenanza vigente y poner `vigente: true`. Mientras `vigente` sea
 * false, la app muestra un aviso de "valores de prueba" en todas las pantallas
 * y en la API.
 *
 * Es el ÚNICO lugar donde se definen precios: la IA nunca calcula importes.
 */
export const TARIFA = {
  // Misma fórmula y mismas variables de entorno que Migue (migue-node/taxi.js):
  // total = bajada + ceil(metros / metrosPorFicha) * valorFicha. Acá se suma,
  // aparte, una estimación de espera para dar un rango realista.
  vigente: process.env.TAXI_VIGENTE === "true",
  fuente:
    process.env.TAXI_VIGENTE === "true"
      ? "Cuadro tarifario municipal vigente"
      : "Valores de demostración (pendiente confirmar cuadro tarifario vigente)",
  actualizada: "2026-12-14",

  /** Importe fijo al iniciar el viaje. */
  bajadaBandera: Number(process.env.TAXI_BAJADA ?? 1200),
  /** Cada cuántos metros cae una ficha. */
  metrosPorFicha: Number(process.env.TAXI_METROS_FICHA ?? 100),
  /** Valor de cada ficha por distancia. */
  valorFicha: Number(process.env.TAXI_FICHA ?? 120),
  /** Valor del minuto de espera / detención (semáforos, tránsito). */
  esperaPorMinuto: 180,

  /** Tarifa nocturna: franja horaria (hora local) y recargo sobre el total. */
  nocturna: { desde: 22, hasta: 6, recargo: 0.2 },

  /** Redondeo del importe mostrado. */
  redondeo: 50,
} as const;

/**
 * Proporción del tiempo de viaje que el auto pasa detenido, según la hora.
 * Sirve para estimar las fichas de espera. Con datos reales de viajes
 * (o de tránsito) este cuadro se puede calibrar.
 */
export function factorDetencion(hora: number): { tipico: number; alto: number; etiqueta: string } {
  const pico = (hora >= 7 && hora < 9) || (hora >= 12 && hora < 14) || (hora >= 18 && hora < 21);
  const noche = hora >= 23 || hora < 6;
  if (pico) return { tipico: 0.3, alto: 0.45, etiqueta: "Hora pico" };
  if (noche) return { tipico: 0.08, alto: 0.18, etiqueta: "Tránsito liviano" };
  return { tipico: 0.18, alto: 0.3, etiqueta: "Tránsito normal" };
}
