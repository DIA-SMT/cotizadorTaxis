import type { Metadata } from "next";
import Acceso from "@/components/Acceso";

export const metadata: Metadata = { title: "taxIA · Ingreso al panel" };

export default function PaginaAcceso() {
  return <Acceso />;
}
