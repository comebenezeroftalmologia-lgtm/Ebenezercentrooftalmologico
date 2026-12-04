"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Expand, RotateCcw, X } from "lucide-react";
import { IconoIA } from "@/components/IconoIA";
import { ConocimientoChat } from "@/app/(marketing)/ayuda/conocimiento/ConocimientoChat";

const STORAGE_POS_KEY = "eb_ia_boton_pos_v1";
const DIAMETRO_BOTON = 56;
const MARGEN_BORDE = 12;

type PosicionFlotante = {
  right: number;
  bottom: number;
};

function ajustarDentroDeVentana(pos: PosicionFlotante): PosicionFlotante {
  if (typeof window === "undefined") return pos;
  const maxRight = Math.max(MARGEN_BORDE, window.innerWidth - DIAMETRO_BOTON - MARGEN_BORDE);
  const maxBottom = Math.max(MARGEN_BORDE, window.innerHeight - DIAMETRO_BOTON - MARGEN_BORDE);
  return {
    right: Math.min(Math.max(MARGEN_BORDE, Math.round(pos.right)), maxRight),
    bottom: Math.min(Math.max(MARGEN_BORDE, Math.round(pos.bottom)), maxBottom),
  };
}

/**
 * Acceso flotante movible (arrastrar y soltar) a la IA del Centro de Conocimiento.
 * Guarda la posición elegida por el usuario para no estorbar sobre tablas ni botones,
 * y abre el panel lateral al hacer clic.
 */
export function BotonFlotanteIA({ nombre }: { nombre?: string }) {
  const pathname = usePathname();
  const [abierto, setAbierto] = useState(false);
  const [montado, setMontado] = useState(false);
  const [version, setVersion] = useState(0);
  const [listo, setListo] = useState(false);

  const [pos, setPos] = useState<PosicionFlotante>({ right: 20, bottom: 20 });
  const [arrastrando, setArrastrando] = useState(false);
  const [enMitadIzquierda, setEnMitadIzquierda] = useState(false);

  const posRef = useRef<PosicionFlotante>(pos);
  posRef.current = pos;

  const ignorarClickRef = useRef(false);
  const dragRef = useRef<{
    startX: number;
    startY: number;
    origRight: number;
    origBottom: number;
    movio: boolean;
  } | null>(null);

  const actualizarLadoTooltip = useCallback((p: PosicionFlotante) => {
    if (typeof window === "undefined") return;
    setEnMitadIzquierda(p.right > window.innerWidth / 2);
  }, []);

  useEffect(() => {
    setListo(true);
    try {
      const guardado = window.localStorage.getItem(STORAGE_POS_KEY);
      if (guardado) {
        const parsed = JSON.parse(guardado) as Partial<PosicionFlotante>;
        if (typeof parsed.right === "number" && typeof parsed.bottom === "number") {
          const ajustada = ajustarDentroDeVentana({
            right: parsed.right,
            bottom: parsed.bottom,
          });
          setPos(ajustada);
          actualizarLadoTooltip(ajustada);
        }
      }
    } catch {
      // Si localStorage está bloqueado, usa esquina inicial por defecto.
    }

    const alRedimensionar = () => {
      setPos((actual) => {
        const ajustada = ajustarDentroDeVentana(actual);
        actualizarLadoTooltip(ajustada);
        return ajustada;
      });
    };
    window.addEventListener("resize", alRedimensionar);
    return () => window.removeEventListener("resize", alRedimensionar);
  }, [actualizarLadoTooltip]);

  useEffect(() => {
    if (!abierto) return;
    const alTeclear = (e: KeyboardEvent) => {
      if (e.key === "Escape") setAbierto(false);
    };
    window.addEventListener("keydown", alTeclear);
    return () => window.removeEventListener("keydown", alTeclear);
  }, [abierto]);

  const iniciarArrastre = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;

    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origRight: posRef.current.right,
      origBottom: posRef.current.bottom,
      movio: false,
    };

    const alMover = (ev: PointerEvent) => {
      const estado = dragRef.current;
      if (!estado) return;
      const dx = ev.clientX - estado.startX;
      const dy = ev.clientY - estado.startY;

      if (!estado.movio && Math.hypot(dx, dy) > 5) {
        estado.movio = true;
        setArrastrando(true);
      }
      if (!estado.movio) return;

      const nueva = ajustarDentroDeVentana({
        right: estado.origRight - dx,
        bottom: estado.origBottom - dy,
      });
      setPos(nueva);
      actualizarLadoTooltip(nueva);
    };

    const alSoltar = () => {
      window.removeEventListener("pointermove", alMover);
      window.removeEventListener("pointerup", alSoltar);
      window.removeEventListener("pointercancel", alSoltar);

      const estado = dragRef.current;
      dragRef.current = null;
      setArrastrando(false);

      if (estado?.movio) {
        ignorarClickRef.current = true;
        window.setTimeout(() => {
          ignorarClickRef.current = false;
        }, 120);
        try {
          window.localStorage.setItem(STORAGE_POS_KEY, JSON.stringify(posRef.current));
        } catch {
          // Ignorar fallo de almacenamiento
        }
      }
    };

    window.addEventListener("pointermove", alMover);
    window.addEventListener("pointerup", alSoltar);
    window.addEventListener("pointercancel", alSoltar);
  };

  if (!listo || pathname.startsWith("/ayuda/conocimiento")) return null;

  const primerNombre = (nombre ?? "").trim().split(/\s+/)[0] || "equipo";

  return createPortal(
    <>
      <style>{`
        @keyframes ebIaFlotar {
          0%, 100% { transform: translateY(0px); }
          50% { transform: translateY(-5px); }
        }
      `}</style>

      {!abierto && (
        <button
          type="button"
          onPointerDown={iniciarArrastre}
          onClick={() => {
            if (ignorarClickRef.current) return;
            setMontado(true);
            setAbierto(true);
          }}
          aria-label="Preguntar a la IA de Ebenezer (arrastra para mover)"
          style={{
            right: pos.right,
            bottom: pos.bottom,
            touchAction: "none",
            animation: arrastrando ? "none" : "ebIaFlotar 3.4s ease-in-out infinite",
          }}
          className={`group fixed z-[90] flex select-none items-center ${
            arrastrando ? "cursor-grabbing" : "cursor-grab"
          } ${enMitadIzquierda ? "flex-row-reverse" : "flex-row"}`}
        >
          {!arrastrando && (
            <span
              className={`pointer-events-none whitespace-nowrap rounded-full bg-[#081A3A] px-3 py-1.5 text-[12px] font-medium text-[#CFE3FF] opacity-0 shadow-[0_4px_14px_rgba(8,26,58,0.3)] transition duration-200 group-hover:translate-x-0 group-hover:opacity-100 ${
                enMitadIzquierda ? "ml-2 -translate-x-2" : "mr-2 translate-x-2"
              }`}
            >
              Pregúntale a la IA · Arrastra para mover
            </span>
          )}

          <span
            className={`relative flex h-14 w-14 items-center justify-center rounded-full border border-[#7DD3FC]/60 shadow-[0_6px_22px_rgba(8,26,58,0.45),0_0_20px_rgba(96,165,250,0.45),0_0_30px_rgba(168,85,247,0.3)] transition-transform duration-150 ${
              arrastrando ? "scale-105 ring-2 ring-[#7DD3FC]/70" : "group-hover:scale-105"
            }`}
            style={{
              backgroundImage: "linear-gradient(135deg, #081A3A 0%, #0F2A5E 55%, #2A1B5C 100%)",
            }}
          >
            <span className="absolute inset-0 animate-ping rounded-full bg-[#60A5FA]/20 [animation-duration:2.8s]" />
            <IconoIA size={38} className="relative" />
          </span>
        </button>
      )}

      {/* Panel lateral */}
      <aside
        role="dialog"
        aria-label="Asistente IA de Ebenezer"
        aria-hidden={!abierto}
        className={`fixed inset-y-0 right-0 z-[100] flex w-full max-w-[430px] select-text flex-col border-l border-[#DCE7F7] bg-[#F8FAFE] text-[#0F172A] shadow-[-12px_0_40px_rgba(8,26,58,0.18)] transition-transform duration-300 ease-out ${
          abierto ? "translate-x-0" : "pointer-events-none translate-x-full"
        }`}
      >
        <header
          className="flex items-center gap-2.5 border-b border-white/10 px-4 py-3 text-white"
          style={{ backgroundImage: "linear-gradient(135deg, #081A3A 0%, #0F2A5E 55%, #2A1B5C 100%)" }}
        >
          <IconoIA size={32} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[14px] font-semibold leading-tight">IA de Ebenezer</p>
            <p className="truncate text-[11px] text-[#A5C8FF]">Responde con los documentos de Calidad</p>
          </div>
          <button
            type="button"
            onClick={() => setVersion((v) => v + 1)}
            title="Nueva conversación"
            className="rounded-lg p-1.5 text-white/75 transition hover:bg-white/10 hover:text-white"
          >
            <RotateCcw className="h-4 w-4" strokeWidth={1.75} />
          </button>
          <Link
            href="/ayuda/conocimiento"
            onClick={() => setAbierto(false)}
            title="Abrir en pantalla completa"
            className="rounded-lg p-1.5 text-white/75 transition hover:bg-white/10 hover:text-white"
          >
            <Expand className="h-4 w-4" strokeWidth={1.75} />
          </Link>
          <button
            type="button"
            onClick={() => setAbierto(false)}
            title="Cerrar"
            className="rounded-lg p-1.5 text-white/75 transition hover:bg-white/10 hover:text-white"
          >
            <X className="h-[18px] w-[18px]" strokeWidth={1.75} />
          </button>
        </header>
        <div className="min-h-0 flex-1 pt-3">
          {montado && <ConocimientoChat key={version} nombre={primerNombre} compacto />}
        </div>
      </aside>
    </>,
    document.body,
  );
}
