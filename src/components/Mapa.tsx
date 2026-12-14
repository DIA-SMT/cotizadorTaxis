"use client";

import maplibregl, { type GeoJSONSource, type Map as TMapa, type Marker as TMarca } from "maplibre-gl";

const { LngLatBounds, Map: MapaGL, Marker, NavigationControl } = maplibregl;
import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { CIUDAD } from "@/config/ciudad";
import type { Coord } from "@/lib/tipos";

// Mismos estilos base que CIMBA (Carto): Voyager muestra comercios y alturas; Dark Matter para el panel.
const ESTILOS = {
  claro: process.env.NEXT_PUBLIC_MAP_STYLE_LIGHT ?? "https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json",
  oscuro: process.env.NEXT_PUBLIC_MAP_STYLE_DARK ?? "https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json",
};

export type MarcaQR = Coord & { codigo: string; nombre: string };
export type MarcaParada = Coord & { codigo: string; nombre: string; unidades: number };
type Relleno = { top: number; bottom: number; left: number; right: number };

type Props = {
  tema?: "claro" | "oscuro";
  origen?: Coord | null;
  destino?: Coord | null;
  ruta?: GeoJSON.LineString | null;
  calor?: GeoJSON.FeatureCollection | null;
  marcasQR?: MarcaQR[];
  paradas?: MarcaParada[];
  /** Posición en vivo (modo «Seguir mi viaje»): dibuja el taxi ahí y, con `seguir`, centra el mapa. */
  posicion?: (Coord & { rumbo?: number | null }) | null;
  seguir?: boolean;
  /** El taxi que recorre la ruta cotizada. Se apaga cuando la ruta es el rastro de un viaje real. */
  animarAuto?: boolean;
  onParada?: (codigo: string) => void;
  provisorio?: Coord | null;
  relleno?: Relleno;
  cursor?: string;
  onClick?: (c: Coord) => void;
  onMarcaQR?: (codigo: string) => void;
  className?: string;
};

// Taxi de San Miguel de Tucumán visto desde arriba (blanco, franja a cuadros, cartel amarillo), apuntando al norte: el marcador lo gira según el rumbo del recorrido.
const AUTO_SVG = `<svg viewBox="0 0 24 40" width="29" height="48" aria-hidden="true">
  <rect x="1.2" y="9" width="3" height="7" rx="1.5" fill="#111"/><rect x="19.8" y="9" width="3" height="7" rx="1.5" fill="#111"/>
  <rect x="1.2" y="26" width="3" height="7" rx="1.5" fill="#111"/><rect x="19.8" y="26" width="3" height="7" rx="1.5" fill="#111"/>
  <rect x="3" y="2" width="18" height="36" rx="7" fill="#fff" stroke="#111" stroke-width="1.6"/>
  <rect x="3.6" y="8.0" width="1.2" height="2.4" fill="#111"/><rect x="4.8" y="8.0" width="1.2" height="2.4" fill="#f4dc00"/><rect x="3.6" y="10.4" width="1.2" height="2.4" fill="#f4dc00"/><rect x="4.8" y="10.4" width="1.2" height="2.4" fill="#111"/><rect x="3.6" y="12.8" width="1.2" height="2.4" fill="#111"/><rect x="4.8" y="12.8" width="1.2" height="2.4" fill="#f4dc00"/><rect x="3.6" y="15.2" width="1.2" height="2.4" fill="#f4dc00"/><rect x="4.8" y="15.2" width="1.2" height="2.4" fill="#111"/><rect x="3.6" y="17.6" width="1.2" height="2.4" fill="#111"/><rect x="4.8" y="17.6" width="1.2" height="2.4" fill="#f4dc00"/><rect x="3.6" y="20.0" width="1.2" height="2.4" fill="#f4dc00"/><rect x="4.8" y="20.0" width="1.2" height="2.4" fill="#111"/><rect x="3.6" y="22.4" width="1.2" height="2.4" fill="#111"/><rect x="4.8" y="22.4" width="1.2" height="2.4" fill="#f4dc00"/><rect x="3.6" y="24.8" width="1.2" height="2.4" fill="#f4dc00"/><rect x="4.8" y="24.8" width="1.2" height="2.4" fill="#111"/><rect x="3.6" y="27.2" width="1.2" height="2.4" fill="#111"/><rect x="4.8" y="27.2" width="1.2" height="2.4" fill="#f4dc00"/><rect x="3.6" y="29.6" width="1.2" height="2.4" fill="#f4dc00"/><rect x="4.8" y="29.6" width="1.2" height="2.4" fill="#111"/><rect x="18.0" y="8.0" width="1.2" height="2.4" fill="#111"/><rect x="19.2" y="8.0" width="1.2" height="2.4" fill="#f4dc00"/><rect x="18.0" y="10.4" width="1.2" height="2.4" fill="#f4dc00"/><rect x="19.2" y="10.4" width="1.2" height="2.4" fill="#111"/><rect x="18.0" y="12.8" width="1.2" height="2.4" fill="#111"/><rect x="19.2" y="12.8" width="1.2" height="2.4" fill="#f4dc00"/><rect x="18.0" y="15.2" width="1.2" height="2.4" fill="#f4dc00"/><rect x="19.2" y="15.2" width="1.2" height="2.4" fill="#111"/><rect x="18.0" y="17.6" width="1.2" height="2.4" fill="#111"/><rect x="19.2" y="17.6" width="1.2" height="2.4" fill="#f4dc00"/><rect x="18.0" y="20.0" width="1.2" height="2.4" fill="#f4dc00"/><rect x="19.2" y="20.0" width="1.2" height="2.4" fill="#111"/><rect x="18.0" y="22.4" width="1.2" height="2.4" fill="#111"/><rect x="19.2" y="22.4" width="1.2" height="2.4" fill="#f4dc00"/><rect x="18.0" y="24.8" width="1.2" height="2.4" fill="#f4dc00"/><rect x="19.2" y="24.8" width="1.2" height="2.4" fill="#111"/><rect x="18.0" y="27.2" width="1.2" height="2.4" fill="#111"/><rect x="19.2" y="27.2" width="1.2" height="2.4" fill="#f4dc00"/><rect x="18.0" y="29.6" width="1.2" height="2.4" fill="#f4dc00"/><rect x="19.2" y="29.6" width="1.2" height="2.4" fill="#111"/>
  <path d="M7 14c0-1.9 2.2-2.8 5-2.8s5 .9 5 2.8l-.9 3.6H7.9z" fill="#1c2b3f"/>
  <path d="M7.9 28h8.2l.7 2.9c0 1.2-2.1 1.8-4.8 1.8s-4.8-.6-4.8-1.8z" fill="#1c2b3f"/>
  <rect x="8.2" y="20" width="7.6" height="4.6" rx="1.2" fill="#f4dc00" stroke="#111" stroke-width="1"/>
</svg>`;

/**
 * Nombres de calles legibles desde más lejos (mismo criterio que CIMBA): los estilos de CARTO
 * esconden el nombre de las calles comunes hasta zoom 16 y lo pintan muy tenue. Se adelantan
 * los zooms y se sube el contraste sobre las capas que ya trae el estilo.
 */
const nombresDeCalles = (oscuro: boolean) =>
  oscuro
    ? [
        { id: "roadname_minor", minzoom: 14.5, size: 10.5, color: "#b9c6d8" },
        { id: "roadname_sec", minzoom: 13.5, size: 11, color: "#c8d4e4" },
        { id: "roadname_pri", minzoom: 12.5, size: 11.5, color: "#d6e0ee" },
        { id: "roadname_major", minzoom: 11.5, size: 12, color: "#e2eaf5" },
      ]
    : [
        { id: "roadname_minor", minzoom: 14.5, size: 10.5, color: "#5b6b7d" },
        { id: "roadname_sec", minzoom: 13.5, size: 11, color: "#4d5c6e" },
        { id: "roadname_pri", minzoom: 12.5, size: 11.5, color: "#41505f" },
        { id: "roadname_major", minzoom: 11.5, size: 12, color: "#36434f" },
      ];
const CLAVE_CALLES = "taxia-calles";
const leerCalles = () => {
  try {
    return localStorage.getItem(CLAVE_CALLES) !== "no";
  } catch {
    return true;
  }
};
const suscribirCalles = (aviso: () => void) => {
  window.addEventListener(CLAVE_CALLES, aviso);
  return () => window.removeEventListener(CLAVE_CALLES, aviso);
};

const VACIO: GeoJSON.FeatureCollection = { type: "FeatureCollection", features: [] };

export default function Mapa({ tema = "claro", origen, destino, ruta, calor, marcasQR, paradas, onParada, posicion, seguir, animarAuto = true, provisorio, relleno, cursor, onClick, onMarcaQR, className }: Props) {
  const caja = useRef<HTMLDivElement>(null);
  const mapa = useRef<TMapa | null>(null);
  const marcas = useRef<{ origen?: TMarca; destino?: TMarca; provisorio?: TMarca; qr: TMarca[] }>({ qr: [] });
  const alClic = useRef(onClick);
  const alQR = useRef(onMarcaQR);
  const alParada = useRef(onParada);
  const rellenoRef = useRef(relleno);
  const [listo, setListo] = useState(false);
  // La elección de ver o no los nombres de calles se recuerda en el navegador.
  const verCalles = useSyncExternalStore(suscribirCalles, leerCalles, () => true);
  const alternarCalles = () => {
    try {
      localStorage.setItem(CLAVE_CALLES, verCalles ? "no" : "si");
    } catch {
      /* sin almacenamiento no se puede recordar */
    }
    window.dispatchEvent(new Event(CLAVE_CALLES));
  };

  // Filtro de nombres de calles: los muestra reforzados o los oculta.
  useEffect(() => {
    const m = mapa.current;
    if (!m || !listo) return;
    const oscuro = tema === "oscuro";
    for (const c of nombresDeCalles(oscuro)) {
      if (!m.getLayer(c.id)) continue;
      m.setLayoutProperty(c.id, "visibility", verCalles ? "visible" : "none");
      if (!verCalles) continue;
      m.setLayerZoomRange(c.id, c.minzoom, 24);
      m.setLayoutProperty(c.id, "text-size", c.size);
      m.setPaintProperty(c.id, "text-color", c.color);
      m.setPaintProperty(c.id, "text-halo-color", oscuro ? "#070a10" : "#ffffff");
      m.setPaintProperty(c.id, "text-halo-width", 1.7);
    }
  }, [verCalles, tema, listo]);

  useEffect(() => {
    alClic.current = onClick;
    alQR.current = onMarcaQR;
    alParada.current = onParada;
    rellenoRef.current = relleno;
  });

  useEffect(() => {
    if (!caja.current) return;
    const [o, s, e, n] = CIUDAD.bbox;
    const m = new MapaGL({
      container: caja.current,
      style: ESTILOS[tema],
      center: [CIUDAD.centro.lng, CIUDAD.centro.lat],
      zoom: 12.6,
      minZoom: 10,
      maxBounds: [o - 0.15, s - 0.12, e + 0.15, n + 0.12],
      attributionControl: { compact: true },
    });
    m.addControl(new NavigationControl({ showCompass: false }), "top-right");
    m.on("click", (ev) => {
      // Tocar una parada oficial la elige; si no, es un toque libre en el mapa.
      const caja: [[number, number], [number, number]] = [[ev.point.x - 9, ev.point.y - 9], [ev.point.x + 9, ev.point.y + 9]];
      const tocada = m.getLayer("paradas") ? m.queryRenderedFeatures(caja, { layers: ["paradas"] })[0] : undefined;
      if (tocada && alParada.current) alParada.current(String(tocada.properties.codigo));
      else alClic.current?.({ lat: ev.lngLat.lat, lng: ev.lngLat.lng });
    });
    m.on("load", () => {
      m.addSource("calor", { type: "geojson", data: VACIO });
      m.addLayer({
        id: "calor",
        type: "heatmap",
        source: "calor",
        paint: {
          "heatmap-weight": ["interpolate", ["linear"], ["get", "n"], 1, 0.25, 12, 1],
          "heatmap-intensity": ["interpolate", ["linear"], ["zoom"], 11, 0.7, 15, 1.8],
          "heatmap-radius": ["interpolate", ["linear"], ["zoom"], 11, 16, 15, 38],
          "heatmap-opacity": 0.82,
          // Secuencial de un solo tono (azul SMT → celeste → casi blanco) sobre fondo oscuro.
          "heatmap-color": ["interpolate", ["linear"], ["heatmap-density"], 0, "rgba(0,102,255,0)", 0.15, "#0b3d91", 0.4, "#0066ff", 0.65, "#2eb1ff", 0.85, "#9ad9ff", 1, "#f2faff"],
        },
      });
      m.addSource("paradas", { type: "geojson", data: VACIO });
      m.addLayer({
        id: "paradas",
        type: "circle",
        source: "paradas",
        minzoom: 12,
        paint: {
          "circle-radius": ["interpolate", ["linear"], ["zoom"], 12, 2.5, 14, 5, 16.5, 8],
          "circle-color": "#f4dc00",
          "circle-stroke-color": "#030e24",
          "circle-stroke-width": ["interpolate", ["linear"], ["zoom"], 12, 1, 15, 2],
        },
      });
      m.on("mouseenter", "paradas", () => (m.getCanvas().style.cursor = "pointer"));
      m.on("mouseleave", "paradas", () => (m.getCanvas().style.cursor = ""));
      m.addSource("ruta", { type: "geojson", data: VACIO });
      m.addLayer({ id: "ruta-borde", type: "line", source: "ruta", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#ffffff", "line-width": 9 } });
      m.addLayer({ id: "ruta", type: "line", source: "ruta", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#0066ff", "line-width": 5 } });
      setListo(true);
    });
    mapa.current = m;
    return () => {
      m.remove();
      mapa.current = null;
      marcas.current = { qr: [] };
      setListo(false);
    };
  }, [tema]);

  useEffect(() => {
    if (mapa.current) mapa.current.getCanvas().style.cursor = cursor ?? "";
  }, [cursor, listo]);

  useEffect(() => {
    const m = mapa.current;
    if (!m || !listo) return;
    const poner = (cual: "origen" | "destino" | "provisorio", c: Coord | null | undefined, clase: string) => {
      marcas.current[cual]?.remove();
      marcas.current[cual] = undefined;
      if (!c) return;
      const el = document.createElement("div");
      el.innerHTML = `<div class="${clase}"></div>`;
      marcas.current[cual] = new Marker({ element: el }).setLngLat([c.lng, c.lat]).addTo(m);
    };
    poner("origen", origen, "marca-origen");
    poner("destino", destino, "marca-destino");
    poner("provisorio", provisorio, "marca-destino");
  }, [origen, destino, provisorio, listo]);

  useEffect(() => {
    const m = mapa.current;
    if (!m || !listo) return;
    (m.getSource("ruta") as GeoJSONSource).setData(ruta ? { type: "Feature", properties: {}, geometry: ruta } : VACIO);
    const r = rellenoRef.current ?? { top: 80, bottom: 80, left: 60, right: 60 };
    if (seguir) return;
    if (ruta && ruta.coordinates.length > 1) {
      const b = new LngLatBounds();
      for (const c of ruta.coordinates) b.extend(c as [number, number]);
      m.fitBounds(b, { padding: r, maxZoom: 15.5, duration: 900 });
    } else if (origen && !destino) {
      m.easeTo({ center: [origen.lng, origen.lat], zoom: Math.max(m.getZoom(), 14), padding: r, duration: 700 });
    }
  }, [ruta, origen, destino, listo, seguir]);

  // Taxi en la posición real del pasajero.
  const enVivo = useRef<TMarca | null>(null);
  useEffect(() => {
    const m = mapa.current;
    if (!m || !listo || !posicion) {
      enVivo.current?.remove();
      enVivo.current = null;
      return;
    }
    if (!enVivo.current) {
      const el = document.createElement("div");
      el.className = "marca-auto";
      el.innerHTML = AUTO_SVG;
      enVivo.current = new Marker({ element: el, rotationAlignment: "map" }).setLngLat([posicion.lng, posicion.lat]).addTo(m);
    }
    enVivo.current.setLngLat([posicion.lng, posicion.lat]);
    if (posicion.rumbo != null) enVivo.current.setRotation(posicion.rumbo);
    if (seguir) m.easeTo({ center: [posicion.lng, posicion.lat], zoom: Math.max(m.getZoom(), 15.5), duration: 800 });
  }, [posicion, seguir, listo]);
  useEffect(
    () => () => {
      enVivo.current?.remove();
      enVivo.current = null;
    },
    [tema],
  );

  useEffect(() => {
    const m = mapa.current;
    if (!m || !listo) return;
    (m.getSource("paradas") as GeoJSONSource).setData({
      type: "FeatureCollection",
      features: (paradas ?? []).map((p) => ({ type: "Feature", properties: { codigo: p.codigo, nombre: p.nombre, unidades: p.unidades }, geometry: { type: "Point", coordinates: [p.lng, p.lat] } })),
    });
  }, [paradas, listo]);

  // Un taxi recorre el viaje cotizado, de origen a destino, y vuelve a empezar.
  useEffect(() => {
    const m = mapa.current;
    if (!m || !listo || !animarAuto || !ruta || ruta.coordinates.length < 2) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const pts = ruta.coordinates as [number, number][];
    const k = Math.cos((pts[0][1] * Math.PI) / 180);
    const acum = [0];
    for (let i = 1; i < pts.length; i++) acum.push(acum[i - 1] + Math.hypot((pts[i][0] - pts[i - 1][0]) * k, pts[i][1] - pts[i - 1][1]));
    const total = acum[acum.length - 1];
    if (!total) return;
    const en = (d: number): [number, number] => {
      const x = Math.min(Math.max(d, 0), total);
      let i = 1;
      while (i < pts.length - 1 && acum[i] < x) i++;
      const tramo = acum[i] - acum[i - 1] || 1;
      const f = (x - acum[i - 1]) / tramo;
      return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * f, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * f];
    };
    const el = document.createElement("div");
    el.className = "marca-auto";
    el.innerHTML = AUTO_SVG;
    const marca = new Marker({ element: el, rotationAlignment: "map" }).setLngLat(pts[0]).addTo(m);
    // Entre 4 y 9 segundos según el largo (total está en grados: 0,01 ≈ 1,1 km).
    const DURACION = Math.min(9000, Math.max(4000, total * 130000));
    const PAUSA = 1600;
    const inicio = performance.now() + 1000; // espera a que el mapa encuadre el recorrido
    let cuadro = 0;
    const paso = (ahora: number) => {
      const t = ahora - inicio;
      if (t >= 0) {
        const f = Math.min(1, (t % (DURACION + PAUSA)) / DURACION);
        const suave = f < 0.5 ? 2 * f * f : 1 - 2 * (1 - f) * (1 - f);
        const d = suave * total;
        const a = en(d - total * 0.004);
        const b = en(d + total * 0.004);
        marca.setLngLat(en(d));
        if (a[0] !== b[0] || a[1] !== b[1]) marca.setRotation((Math.atan2((b[0] - a[0]) * k, b[1] - a[1]) * 180) / Math.PI);
      }
      cuadro = requestAnimationFrame(paso);
    };
    cuadro = requestAnimationFrame(paso);
    return () => {
      cancelAnimationFrame(cuadro);
      marca.remove();
    };
  }, [ruta, listo, animarAuto]);

  useEffect(() => {
    const m = mapa.current;
    if (!m || !listo) return;
    (m.getSource("calor") as GeoJSONSource).setData(calor ?? VACIO);
  }, [calor, listo]);

  useEffect(() => {
    const m = mapa.current;
    if (!m || !listo) return;
    marcas.current.qr.forEach((x) => x.remove());
    marcas.current.qr = (marcasQR ?? []).map((p) => {
      const el = document.createElement("button");
      el.className = "marca-qr";
      el.textContent = "QR";
      el.title = p.nombre;
      el.setAttribute("aria-label", `Punto QR ${p.nombre}`);
      el.addEventListener("click", (ev) => {
        ev.stopPropagation();
        alQR.current?.(p.codigo);
      });
      return new Marker({ element: el }).setLngLat([p.lng, p.lat]).addTo(m);
    });
  }, [marcasQR, listo]);

  // MapLibre fuerza position: relative en su contenedor: por eso va adentro de otro div.
  return (
    <div className={className}>
      <div ref={caja} className="size-full" />
      <button
        type="button"
        onClick={alternarCalles}
        aria-pressed={verCalles}
        aria-label={verCalles ? "Ocultar los nombres de las calles" : "Mostrar los nombres de las calles"}
        title={verCalles ? "Ocultar los nombres de las calles" : "Mostrar los nombres de las calles"}
        className={`filtro-calles ${verCalles ? "activo" : ""}`}
      >
        <span aria-hidden="true">Aa</span>
        <span className="filtro-calles-texto">Nombres de calles</span>
      </button>
    </div>
  );
}
