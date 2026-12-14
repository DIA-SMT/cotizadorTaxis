import type { Metadata } from "next";
import Acceso from "@/components/Acceso";

export const metadata: Metadata = { title: "Taxi SMT · Ingreso al panel" };

export default function PaginaAcceso() {
  return <Acceso />;
}
