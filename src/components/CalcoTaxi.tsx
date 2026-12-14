"use client";

import { Printer } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useParams } from "next/navigation";
import QRCode from "qrcode";
import { useEffect, useState } from "react";

/** Calco de 10 × 14 cm para pegar dentro del taxi (respaldo del asiento delantero). */
export default function CalcoTaxi() {
  const { licencia } = useParams<{ licencia: string }>();
  const numero = licencia.replace(/\D/g, "");
  const [svg, setSvg] = useState("");
  const [patente, setPatente] = useState("");

  useEffect(() => {
    let vivo = true;
    const base = (process.env.NEXT_PUBLIC_BASE_URL ?? window.location.origin).replace(/\/$/, "");
    QRCode.toString(`${base}/t/${numero}`, { type: "svg", errorCorrectionLevel: "Q", margin: 0, color: { dark: "#030e24", light: "#ffffff" } }).then((s) => vivo && setSvg(s));
    fetch(`/api/taxi/${numero}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => vivo && j && setPatente(j.taxi.patente));
    return () => {
      vivo = false;
    };
  }, [numero]);

  return (
    <div className="tema-claro min-h-dvh bg-crema-2 py-6 print:bg-white print:py-0">
      <div className="no-imprimir mx-auto mb-4 flex w-[100mm] items-center justify-between">
        <Link href="/panel" className="text-sm font-medium text-azul-fuerte hover:underline">
          ← Panel
        </Link>
        <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-2 rounded-full bg-noche px-4 py-2 text-sm font-semibold text-white">
          <Printer className="size-4" /> Imprimir
        </button>
      </div>
      <article className="mx-auto flex h-[140mm] w-[100mm] flex-col rounded-[5mm] bg-amarillo p-[6mm] text-noche shadow-2xl print:rounded-none print:shadow-none" style={{ printColorAdjust: "exact", WebkitPrintColorAdjust: "exact" }}>
        <header className="flex items-center gap-[2.5mm]">
          <span className="grid size-[9mm] place-items-center rounded-full bg-white">
            <Image src="/marca/isotipo-smt.png" alt="" width={24} height={24} />
          </span>
          <p className="text-[11pt] font-bold leading-none">
            taxIA
            <span className="mt-[0.8mm] block text-[5.5pt] font-semibold uppercase tracking-[0.18em] opacity-70">Municipalidad de San Miguel de Tucumán</span>
          </p>
        </header>
        <h1 className="mt-[5mm] text-[19pt] font-bold leading-[1.05] tracking-tight">
          Viajá tranquilo.
          <br />
          Escaneá este taxi.
        </h1>
        <div className="mx-auto mt-[5mm] size-[56mm] rounded-[3mm] bg-white p-[4mm] [&>svg]:size-full" dangerouslySetInnerHTML={{ __html: svg }} />
        <ul className="mt-[4mm] space-y-[1mm] text-[8.5pt] font-medium">
          <li>✓ Verificá que está habilitado</li>
          <li>✓ Conocé el precio estimado de tu viaje</li>
          <li>✓ Avisá si te cobraron de más</li>
        </ul>
        <footer className="mt-auto flex items-end justify-between border-t border-noche/25 pt-[3mm]">
          <p className="text-[6.5pt] font-semibold uppercase tracking-[0.14em] opacity-70">
            Licencia
            <span className="block font-mono text-[15pt] font-bold tracking-normal opacity-100">N.º {numero}</span>
          </p>
          <p className="text-right text-[6.5pt] font-semibold uppercase tracking-[0.14em] opacity-70">
            Patente
            <span className="block font-mono text-[15pt] font-bold tracking-normal opacity-100">{patente || "—"}</span>
          </p>
        </footer>
      </article>
    </div>
  );
}
