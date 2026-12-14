"use client";

import maplibregl, { type GeoJSONSource, type Map as TMapa, type Marker as TMarca } from "maplibre-gl";

const { LngLatBounds, Map: MapaGL, Marker, NavigationControl } = maplibregl;
import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useRef, useState } from "react";
import { CIUDAD } from "@/config/ciudad";
import type { Coord } from "@/lib/tipos";

// Mismos estilos base que CIMBA (Carto): Voyager muestra comercios y alturas; Dark Matter para el panel.
const ESTILOS = {
  claro: process.env.NEXT_PUBLIC_MAP_STYLE_LIGHT ?? "https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json",
  oscuro: process.env.NEXT_PUBLIC_MAP_STYLE_DARK ?? "https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json",
};

export type MarcaQR = Coord & { codigo: string; nombre: string };
type Relleno = { top: number; bottom: number; left: number; right: number };

type Props = {
  tema?: "claro" | "oscuro";
  origen?: Coord | null;
  destino?: Coord | null;
  ruta?: GeoJSON.LineString | null;
  calor?: GeoJSON.FeatureCollection | null;
  marcasQR?: MarcaQR[];
  provisorio?: Coord | null;
  relleno?: Relleno;
  cursor?: string;
  onClick?: (c: Coord) => void;
  onMarcaQR?: (codigo: string) => void;
  className?: string;
};

const VACIO: GeoJSON.FeatureCollection = { type: "FeatureCollection", features: [] };

export default function Mapa({ tema = "claro", origen, destino, ruta, calor, marcasQR, provisorio, relleno, cursor, onClick, onMarcaQR, className }: Props) {
  const caja = useRef<HTMLDivElement>(null);
  const mapa = useRef<TMapa | null>(null);
  const marcas = useRef<{ origen?: TMarca; destino?: TMarca; provisorio?: TMarca; qr: TMarca[] }>({ qr: [] });
  const alClic = useRef(onClick);
  const alQR = useRef(onMarcaQR);
  const rellenoRef = useRef(relleno);
  const [listo, setListo] = useState(false);

  useEffect(() => {
    alClic.current = onClick;
    alQR.current = onMarcaQR;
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
    m.on("click", (ev) => alClic.current?.({ lat: ev.lngLat.lat, lng: ev.lngLat.lng }));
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
    if (ruta && ruta.coordinates.length > 1) {
      const b = new LngLatBounds();
      for (const c of ruta.coordinates) b.extend(c as [number, number]);
      m.fitBounds(b, { padding: r, maxZoom: 15.5, duration: 900 });
    } else if (origen && !destino) {
      m.easeTo({ center: [origen.lng, origen.lat], zoom: Math.max(m.getZoom(), 14), padding: r, duration: 700 });
    }
  }, [ruta, origen, destino, listo]);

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
    </div>
  );
}
