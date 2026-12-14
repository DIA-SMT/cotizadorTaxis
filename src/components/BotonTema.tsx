"use client";

import { Moon, Sun } from "lucide-react";
import { cambiarTema, useTema } from "@/lib/tema";

export default function BotonTema({ className = "" }: { className?: string }) {
  const tema = useTema();
  const otro = tema === "oscuro" ? "claro" : "oscuro";
  return (
    <button
      type="button"
      onClick={() => cambiarTema(otro)}
      aria-label={`Cambiar a tema ${otro}`}
      title={`Cambiar a tema ${otro}`}
      className={`grid size-11 place-items-center rounded-full bg-noche text-white shadow-lg shadow-noche/25 ring-1 ring-white/10 transition hover:text-amarillo ${className}`}
    >
      {tema === "oscuro" ? <Sun className="size-5" /> : <Moon className="size-5" />}
    </button>
  );
}
