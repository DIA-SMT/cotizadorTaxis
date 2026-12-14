"use client";

import { Printer } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useParams } from "next/navigation";
import QRCode from "qrcode";
import { useEffect, useState } from "react";
import type { PuntoQR } from "@/lib/tipos";

/** Afiche A4 listo para imprimir y pegar en la parada. */
export default function AficheQR() {
  const { codigo } = useParams<{ codigo: string }>();
  const [punto, setPunto] = useState<PuntoQR | null>(null);
  const [svg, setSvg] = useState("");
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let vivo = true;
    (async () => {
      const r = await fetch(`/api/qr/${encodeURIComponent(codigo)}`);
      if (!r.ok) return vivo && setError("No existe un punto QR con ese código.");
      const j = (await r.json()) as { punto: PuntoQR };
      const base = (process.env.NEXT_PUBLIC_BASE_URL ?? window.location.origin).replace(/\/$/, "");
      const destino = `${base}/q/${j.punto.codigo}`;
      const dibujo = await QRCode.toString(destino, { type: "svg", errorCorrectionLevel: "Q", margin: 0, color: { dark: "#030e24", light: "#ffffff" } });
      if (!vivo) return;
      setPunto(j.punto);
      setUrl(destino);
      setSvg(dibujo);
    })();
    return () => {
      vivo = false;
    };
  }, [codigo]);

  if (error) return <p className="p-10 text-center text-tinta-2">{error}</p>;
  if (!punto) return null;

  return (
    <div className="tema-claro min-h-dvh bg-crema-2 py-6 print:bg-white print:py-0">
      <div className="no-imprimir mx-auto mb-4 flex w-[210mm] max-w-full items-center justify-between px-4">
        <Link href="/panel" className="text-sm font-medium text-azul-fuerte hover:underline">
          ← Volver al panel
        </Link>
        <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-2 rounded-full bg-noche px-4 py-2 text-sm font-semibold text-white">
          <Printer className="size-4" /> Imprimir
        </button>
      </div>

      <article className="mx-auto flex h-[297mm] w-[210mm] max-w-full flex-col overflow-hidden bg-noche text-white shadow-2xl print:shadow-none" style={{ printColorAdjust: "exact", WebkitPrintColorAdjust: "exact" }}>
        <header className="flex items-center gap-4 px-[16mm] pt-[16mm]">
          <span className="grid size-[16mm] place-items-center rounded-full bg-white">
            <Image src="/marca/isotipo-smt.png" alt="" width={44} height={44} />
          </span>
          <p className="leading-tight">
            <span className="block text-[20pt] font-bold">
              tax<span className="text-amarillo">IA</span>
            </span>
            <span className="block text-[8pt] font-medium uppercase tracking-[0.22em] text-white/60">Municipalidad de San Miguel de Tucumán</span>
          </p>
        </header>

        <div className="px-[16mm] pt-[14mm]">
          <p className="text-[11pt] font-semibold uppercase tracking-[0.2em] text-amarillo">Antes de subir</p>
          <h1 className="mt-[3mm] text-[46pt] font-bold leading-[1.02] tracking-tight">
            ¿Cuánto sale
            <br />
            <em className="text-amarillo">tu taxi</em>?
          </h1>
          <p className="mt-[6mm] max-w-[130mm] text-[14pt] leading-snug text-white/80">Escaneá el código con la cámara del celular y conocé el precio estimado de tu viaje desde acá. Gratis y sin instalar nada.</p>
        </div>

        <div className="mx-[16mm] mt-auto flex items-end gap-[10mm] rounded-[8mm] bg-amarillo p-[9mm] text-noche">
          <div className="size-[82mm] shrink-0 rounded-[5mm] bg-white p-[6mm] [&>svg]:size-full" dangerouslySetInnerHTML={{ __html: svg }} />
          <div className="min-w-0 pb-[2mm]">
            <p className="text-[9pt] font-semibold uppercase tracking-[0.18em] opacity-70">Estás en</p>
            <p className="mt-[1mm] text-[20pt] font-bold leading-tight">{punto.nombre}</p>
            <ol className="mt-[6mm] space-y-[1.5mm] text-[11pt] font-medium">
              <li>1. Escaneá el código</li>
              <li>2. Decí a dónde vas</li>
              <li>3. Mirá el precio estimado</li>
            </ol>
          </div>
        </div>

        <footer className="flex items-center justify-between px-[16mm] pb-[12mm] pt-[8mm] text-[8.5pt] text-white/60">
          <span className="font-mono">{url.replace(/^https?:\/\//, "")}</span>
          <span>El importe final lo marca el reloj taxímetro.</span>
        </footer>
      </article>
    </div>
  );
}
