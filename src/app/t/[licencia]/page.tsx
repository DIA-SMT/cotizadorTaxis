import { Suspense } from "react";
import TaxiQR from "@/components/TaxiQR";

/** Destino del QR que va dentro del taxi: /t/LICENCIA verifica la habilitación y permite comparar lo cobrado. */
export default function PaginaTaxi() {
  return (
    <Suspense fallback={<div className="grid h-dvh place-items-center bg-crema text-sm text-tinta-3">Consultando el padrón…</div>}>
      <TaxiQR />
    </Suspense>
  );
}
