import "server-only";
import { paradaMasCercana } from "@/config/paradas";
import { dentroDelArea } from "@/config/ciudad";
import { registrarEvento } from "./db";
import { calcularRuta, distanciaRecta, resolverLugar } from "./geo";
import { calcularTarifa, horaLocal, pesos, resolverCuando } from "./tarifa";
import type { Canal, Cotizacion, Lugar } from "./tipos";

export class ErrorCotizacion extends Error {
  constructor(
    public codigo: "origen_no_encontrado" | "destino_no_encontrado" | "fuera_de_area" | "mismo_punto" | "datos_incompletos",
    mensaje: string,
  ) {
    super(mensaje);
  }
}

type Entrada = Lugar | string | null | undefined;

async function resolver(e: Entrada, cual: "origen" | "destino"): Promise<Lugar> {
  if (!e) throw new ErrorCotizacion("datos_incompletos", `Falta el ${cual} del viaje.`);
  if (typeof e !== "string") {
    if (!Number.isFinite(e.lat) || !Number.isFinite(e.lng)) throw new ErrorCotizacion("datos_incompletos", `El ${cual} no tiene coordenadas válidas.`);
    if (!dentroDelArea(e.lat, e.lng)) throw new ErrorCotizacion("fuera_de_area", `El ${cual} está fuera del Gran San Miguel de Tucumán.`);
    return { nombre: String(e.nombre ?? "Punto en el mapa").slice(0, 120), detalle: e.detalle?.slice(0, 120), lat: e.lat, lng: e.lng, fuente: e.fuente };
  }
  const l = await resolverLugar(e);
  if (!l) {
    throw new ErrorCotizacion(
      cual === "origen" ? "origen_no_encontrado" : "destino_no_encontrado",
      `No encontré "${e}" en San Miguel de Tucumán. Probá con calle y altura, una esquina o un lugar conocido.`,
    );
  }
  return l;
}

/** Cotiza un viaje. Es la única puerta de entrada: la usan la web, los QR y la API para Migue. */
export async function cotizar(p: {
  origen: Entrada;
  destino: Entrada;
  cuando?: string | null;
  canal?: Canal;
  qr?: string | null;
  registrar?: boolean;
}): Promise<Cotizacion> {
  const [origen, destino] = await Promise.all([resolver(p.origen, "origen"), resolver(p.destino, "destino")]);
  if (distanciaRecta(origen, destino) < 150) {
    throw new ErrorCotizacion("mismo_punto", "El origen y el destino están prácticamente en el mismo lugar.");
  }

  const ruta = await calcularRuta(origen, destino);
  const fecha = resolverCuando(p.cuando);
  const local = horaLocal(fecha);
  const tarifa = calcularTarifa(ruta.distanciaM, ruta.duracionS, local.hora);

  const km = (ruta.distanciaM / 1000).toLocaleString("es-AR", { maximumFractionDigits: 1 });
  const min = Math.max(1, Math.round(ruta.duracionS / 60));
  const cerca = paradaMasCercana(origen);
  const parada = cerca ? { codigo: cerca.codigo, nombre: cerca.nombre, unidades: cerca.unidades, metros: cerca.metros } : null;
  const texto =
    `🚕 De ${origen.nombre} a ${destino.nombre}: ${pesos(tarifa.estimado)} aprox. ` +
    `(entre ${pesos(tarifa.minimo)} y ${pesos(tarifa.maximo)}). ` +
    `Son ${km} km, unos ${min} min${tarifa.nocturna ? ", con tarifa nocturna" : ""}. ` +
    `Es una estimación: el importe final lo marca el reloj taxímetro.` +
    (parada && parada.metros > 40 ? ` Parada de taxis más cercana: ${parada.nombre}, a ${parada.metros} m.` : "") +
    (tarifa.vigente ? "" : " (Valores de prueba, todavía no oficiales.)");

  let id: number | null = null;
  if (p.registrar !== false) {
    try {
      id = registrarEvento({
        tipo: "cotizacion",
        hora: local.hora,
        dia: local.dia,
        canal: p.canal ?? "web",
        qr: p.qr,
        origen,
        destino,
        distanciaM: ruta.distanciaM,
        precio: tarifa.estimado,
      });
    } catch (e) {
      console.error("No se pudo registrar la cotización:", e);
    }
  }

  return {
    id,
    origen,
    destino,
    distanciaM: Math.round(ruta.distanciaM),
    duracionS: Math.round(ruta.duracionS),
    rutaAproximada: ruta.aproximada,
    geometria: ruta.geometria,
    cuando: { iso: fecha.toISOString(), hora: local.hora, etiqueta: local.etiqueta },
    tarifa,
    parada,
    texto,
  };
}
