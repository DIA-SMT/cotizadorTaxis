export type Coord = { lat: number; lng: number };

export type Lugar = Coord & {
  nombre: string;
  detalle?: string;
  fuente?: "local" | "mapa" | "qr" | "gps" | "busqueda";
};

export type Desglose = { concepto: string; detalle: string; importe: number };

export type Cotizacion = {
  id: number | null;
  origen: Lugar;
  destino: Lugar;
  distanciaM: number;
  duracionS: number;
  rutaAproximada: boolean;
  geometria: GeoJSON.LineString;
  cuando: { iso: string; hora: number; etiqueta: string };
  tarifa: {
    estimado: number;
    minimo: number;
    maximo: number;
    nocturna: boolean;
    transito: string;
    desglose: Desglose[];
    vigente: boolean;
    fuente: string;
  };
  /** Parada oficial más cercana al origen, si hay una a distancia caminable. */
  parada: { codigo: string; nombre: string; unidades: number; metros: number } | null;
  texto: string;
};

export type PuntoQR = Coord & {
  codigo: string;
  nombre: string;
  tipo: string;
  activo: boolean;
  creado: string;
  escaneos?: number;
  cotizaciones?: number;
};

export type Canal = "web" | "qr" | "migue" | "api";
