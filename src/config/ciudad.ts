import type { Lugar } from "@/lib/tipos";

export const CIUDAD = {
  nombre: "San Miguel de Tucumán",
  centro: { lat: -26.8305, lng: -65.2038 },
  /** Gran San Miguel de Tucumán, incluye Yerba Buena y el aeropuerto. [oeste, sur, este, norte] */
  bbox: [-65.36, -26.95, -65.05, -26.72] as [number, number, number, number],
};

export function dentroDelArea(lat: number, lng: number): boolean {
  const [o, s, e, n] = CIUDAD.bbox;
  return lng >= o && lng <= e && lat >= s && lat <= n;
}

type LugarConocido = Lugar & { alias: string[]; tipo: string };

/** Lugares frecuentes (coordenadas verificadas contra OpenStreetMap). Resuelven al instante, sin red. */
export const LUGARES: LugarConocido[] = [
  { nombre: "Plaza Independencia", detalle: "Centro", lat: -26.83049, lng: -65.20386, tipo: "plaza", alias: ["plaza principal", "la plaza", "centro", "microcentro"] },
  { nombre: "Terminal de Ómnibus", detalle: "Av. Brígido Terán", lat: -26.83558, lng: -65.19376, tipo: "transporte", alias: ["terminal", "la terminal", "terminal de colectivos"] },
  { nombre: "Aeropuerto Benjamín Matienzo", detalle: "Cevil Pozo", lat: -26.83811, lng: -65.10654, tipo: "transporte", alias: ["aeropuerto", "el aeropuerto", "matienzo"] },
  { nombre: "Mercado del Norte", detalle: "Mendoza y Maipú", lat: -26.82729, lng: -65.20742, tipo: "comercio", alias: ["mercado", "el mercado"] },
  { nombre: "Hospital Padilla", detalle: "Alberdi 550", lat: -26.83648, lng: -65.21513, tipo: "salud", alias: ["padilla", "hospital angel c padilla"] },
  { nombre: "Hospital Centro de Salud", detalle: "Av. Avellaneda", lat: -26.82208, lng: -65.19549, tipo: "salud", alias: ["centro de salud", "zenon santillan"] },
  { nombre: "Hospital Avellaneda", detalle: "Catamarca 2000", lat: -26.80117, lng: -65.20491, tipo: "salud", alias: ["hospital de clinicas", "avellaneda hospital"] },
  { nombre: "Casa Histórica", detalle: "Congreso 141", lat: -26.83301, lng: -65.20432, tipo: "turismo", alias: ["casa historica de la independencia", "casita de tucuman", "casa de la independencia"] },
  { nombre: "Casa de Gobierno", detalle: "Frente a Plaza Independencia", lat: -26.82998, lng: -65.20506, tipo: "gobierno", alias: ["gobernacion"] },
  { nombre: "Parque 9 de Julio", detalle: "Av. Soldati", lat: -26.82704, lng: -65.18609, tipo: "parque", alias: ["parque 9", "el parque", "parque nueve de julio"] },
  { nombre: "Palacio de los Deportes", detalle: "Parque 9 de Julio", lat: -26.83157, lng: -65.18149, tipo: "deporte", alias: ["palacio"] },
  { nombre: "Plaza Urquiza", detalle: "Barrio Norte", lat: -26.81926, lng: -65.20266, tipo: "plaza", alias: ["urquiza", "barrio norte"] },
  { nombre: "Teatro San Martín", detalle: "Av. Sarmiento", lat: -26.81781, lng: -65.20335, tipo: "cultura", alias: ["teatro", "legislatura vieja"] },
  { nombre: "Plaza San Martín", detalle: "Barrio Sur", lat: -26.83905, lng: -65.21068, tipo: "plaza", alias: ["barrio sur"] },
  { nombre: "Plaza Alberdi", detalle: "Estación Mitre", lat: -26.82176, lng: -65.21123, tipo: "plaza", alias: ["estacion mitre", "estacion de trenes", "alberdi plaza"] },
  { nombre: "Plaza Belgrano", detalle: "Ciudadela", lat: -26.83734, lng: -65.21656, tipo: "plaza", alias: ["belgrano plaza"] },
  { nombre: "Parque Avellaneda", detalle: "Av. Mate de Luna", lat: -26.82616, lng: -65.22411, tipo: "parque", alias: ["cementerio del oeste"] },
  { nombre: "Estadio Monumental José Fierro", detalle: "Atlético Tucumán", lat: -26.81289, lng: -65.19954, tipo: "deporte", alias: ["cancha de atletico", "atletico", "monumental", "jose fierro"] },
  { nombre: "Estadio La Ciudadela", detalle: "San Martín de Tucumán", lat: -26.8362, lng: -65.22979, tipo: "deporte", alias: ["cancha de san martin", "la ciudadela", "ciudadela"] },
  { nombre: "Quinta Agronómica (UNT)", detalle: "Av. Roca / Pellegrini", lat: -26.84169, lng: -65.2315, tipo: "educacion", alias: ["quinta", "unt", "facultad", "universidad"] },
  { nombre: "Shopping del Jardín", detalle: "Terminal", lat: -26.83571, lng: -65.19384, tipo: "comercio", alias: ["shopping terminal"] },
  { nombre: "Portal Tucumán Shopping", detalle: "Yerba Buena", lat: -26.82222, lng: -65.2679, tipo: "comercio", alias: ["portal", "shopping portal", "shopping yerba buena"] },
  { nombre: "Parque Guillermina", detalle: "Av. Mate de Luna al 4000", lat: -26.82516, lng: -65.26045, tipo: "parque", alias: ["guillermina"] },
  { nombre: "Mercofrut", detalle: "Av. Democracia", lat: -26.86582, lng: -65.20102, tipo: "comercio", alias: ["mercado frutihorticola"] },
];

/** Zonas aproximadas para nombrar corredores en el panel (centro de referencia, no límites oficiales). */
export const ZONAS: { nombre: string; lat: number; lng: number }[] = [
  { nombre: "Microcentro", lat: -26.8305, lng: -65.2045 },
  { nombre: "Barrio Norte", lat: -26.819, lng: -65.2035 },
  { nombre: "Barrio Sur", lat: -26.8405, lng: -65.208 },
  { nombre: "Terminal / El Bajo", lat: -26.8345, lng: -65.193 },
  { nombre: "Parque 9 de Julio", lat: -26.829, lng: -65.183 },
  { nombre: "Ciudadela", lat: -26.837, lng: -65.226 },
  { nombre: "Villa Luján", lat: -26.823, lng: -65.229 },
  { nombre: "Mate de Luna oeste", lat: -26.826, lng: -65.25 },
  { nombre: "Yerba Buena", lat: -26.818, lng: -65.285 },
  { nombre: "Villa Urquiza / Norte", lat: -26.803, lng: -65.207 },
  { nombre: "Villa 9 de Julio", lat: -26.812, lng: -65.19 },
  { nombre: "San Cayetano / Sur", lat: -26.857, lng: -65.205 },
  { nombre: "Villa Alem / Suroeste", lat: -26.852, lng: -65.228 },
  { nombre: "Banda del Río Salí", lat: -26.836, lng: -65.165 },
  { nombre: "Aeropuerto", lat: -26.838, lng: -65.107 },
];

export function zonaDe(lat: number, lng: number): string {
  let mejor = ZONAS[0];
  let d = Infinity;
  for (const z of ZONAS) {
    const dd = (z.lat - lat) ** 2 + ((z.lng - lng) * 0.89) ** 2;
    if (dd < d) [d, mejor] = [dd, z];
  }
  return mejor.nombre;
}
