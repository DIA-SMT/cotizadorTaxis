import type { Metadata } from "next";
import { Suspense } from "react";
import AficheQR from "@/components/AficheQR";

export const metadata: Metadata = { title: "taxIA · Afiche QR" };

export default function PaginaAfiche() {
  return (
    <Suspense fallback={null}>
      <AficheQR />
    </Suspense>
  );
}
