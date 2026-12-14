import { Suspense } from "react";
import CotizadorQR from "@/components/CotizadorQR";

/** Destino de los códigos QR de la vía pública: /q/CODIGO abre el cotizador con el origen ya puesto. */
export default function PaginaQR() {
  return (
    <Suspense fallback={<div className="grid h-dvh place-items-center bg-crema text-sm text-tinta-3">Abriendo el cotizador…</div>}>
      <CotizadorQR />
    </Suspense>
  );
}
