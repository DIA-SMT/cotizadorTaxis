import type { Metadata } from "next";
import { Suspense } from "react";
import CalcoTaxi from "@/components/CalcoTaxi";

export const metadata: Metadata = { title: "Taxi SMT · Calco QR" };

export default function PaginaCalco() {
  return (
    <Suspense fallback={null}>
      <CalcoTaxi />
    </Suspense>
  );
}
