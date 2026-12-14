"use client";

import { useSyncExternalStore } from "react";

export type Tema = "claro" | "oscuro";
const EVENTO = "taxia-tema";
const CLAVE = "taxia-tema";

/** Se ejecuta antes de pintar la página (ver layout.tsx) para que no haya parpadeo de tema. */
export const GUION_TEMA = `(function(){try{var t=localStorage.getItem("${CLAVE}");if(t!=="claro"&&t!=="oscuro")t=matchMedia("(prefers-color-scheme: dark)").matches?"oscuro":"claro";document.documentElement.dataset.tema=t}catch(e){}})()`;

const leer = (): Tema => (document.documentElement.dataset.tema === "oscuro" ? "oscuro" : "claro");
const suscribir = (aviso: () => void) => {
  window.addEventListener(EVENTO, aviso);
  return () => window.removeEventListener(EVENTO, aviso);
};

/** Tema actual. Por defecto sigue al del dispositivo; si la persona lo cambia, se recuerda. */
export function useTema(): Tema {
  return useSyncExternalStore(suscribir, leer, () => "claro");
}

export function cambiarTema(t: Tema) {
  document.documentElement.dataset.tema = t;
  try {
    localStorage.setItem(CLAVE, t);
  } catch {
    /* modo privado: el cambio vale hasta recargar */
  }
  window.dispatchEvent(new Event(EVENTO));
}
