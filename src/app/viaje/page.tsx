import type { Metadata } from "next";
import { Suspense } from "react";
import Viaje from "@/components/Viaje";

export const metadata: Metadata = { title: "taxIA · Seguir mi viaje" };

/** Reloj en vivo con el GPS del celular: /viaje, o /viaje?taxi=LICENCIA si se entra desde el QR del taxi. */
export default function PaginaViaje() {
  return (
    <Suspense fallback={<div className="grid h-dvh place-items-center bg-crema text-sm text-tinta-3">Preparando el reloj…</div>}>
      <Viaje />
    </Suspense>
  );
}
