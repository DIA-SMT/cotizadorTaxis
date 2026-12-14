"use client";

import { useParams } from "next/navigation";
import Cotizador from "./Cotizador";

export default function CotizadorQR() {
  const { codigo } = useParams<{ codigo: string }>();
  return <Cotizador qr={codigo} />;
}
