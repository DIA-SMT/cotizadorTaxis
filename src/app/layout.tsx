import type { Metadata, Viewport } from "next";
import { JetBrains_Mono, Poppins } from "next/font/google";
import "./globals.css";

const poppins = Poppins({ variable: "--font-poppins", subsets: ["latin"], weight: ["400", "500", "600", "700"] });
const jbmono = JetBrains_Mono({ variable: "--font-jbmono", subsets: ["latin"], weight: ["500", "700"] });

export const metadata: Metadata = {
  title: "Taxi SMT · ¿Cuánto sale tu viaje?",
  description: "Cotizador de viajes en taxi de la Municipalidad de San Miguel de Tucumán. Sabé el precio estimado antes de subir.",
};

export const viewport: Viewport = { themeColor: "#030e24", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es-AR" className={`${poppins.variable} ${jbmono.variable} h-full antialiased`}>
      <body className="min-h-full">{children}</body>
    </html>
  );
}
