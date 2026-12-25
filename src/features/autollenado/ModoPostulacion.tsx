"use client";

import { useEffect, useState } from "react";
import { Aviso, Tarjeta } from "@/ui/ui";

const APP = "empleatech-app";
const EXTENSION = "empleatech-extension";
/** Las primeras postulaciones siempre las apruebas tú, aun con «Postula por mí» (ver core/autollenado/envioAuto). */
const SUPERVISADAS = 5;

/**
 * Dos formas de postular, en lenguaje llano. La elección la guarda la extensión, que es quien envía:
 * «Yo reviso y envío» frena antes de enviar (recomendada, es la de por defecto); «Postula por mí» envía sola los
 * formularios que quedan completos, hasta 10 al día. Sin la extensión instalada, explica cómo activarla.
 */
export default function ModoPostulacion() {
  const [instalada, setInstalada] = useState(false);
  const [auto, setAuto] = useState<boolean | null>(null);
  const [supervisadas, setSupervisadas] = useState(0);

  useEffect(() => {
    const escuchar = (e: MessageEvent) => {
      if (e.source !== window || e.origin !== window.location.origin || e.data?.fuente !== EXTENSION) return;
      if (e.data.tipo === "lista") {
        setInstalada(true);
        // Ya sabemos que está; preguntamos el modo vigente.
        window.postMessage({ fuente: APP, tipo: "modo" }, window.location.origin);
      }
      if (e.data.tipo === "modo" && e.data.ok) {
        setInstalada(true);
        setAuto(e.data.auto === true);
        setSupervisadas(typeof e.data.supervisadas === "number" ? e.data.supervisadas : 0);
      }
    };
    window.addEventListener("message", escuchar);
    // La extensión avisa con «lista» al cargar; si ya cargó, «hola» la hace avisar de nuevo, y pedimos el modo.
    window.postMessage({ fuente: APP, tipo: "hola" }, window.location.origin);
    window.postMessage({ fuente: APP, tipo: "modo" }, window.location.origin);
    return () => window.removeEventListener("message", escuchar);
  }, []);

  const elegir = (nuevoAuto: boolean) => {
    if (!instalada || nuevoAuto === auto) return;
    setAuto(nuevoAuto); // optimista; la extensión confirma por «modo»
    window.postMessage({ fuente: APP, tipo: "modo", auto: nuevoAuto }, window.location.origin);
  };

  const faltan = Math.max(0, SUPERVISADAS - supervisadas);

  return (
    <Tarjeta titulo="¿Cómo quieres postular?" className="mb-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <Opcion
          activa={auto === false}
          disponible={instalada}
          recomendada
          titulo="Yo reviso y envío"
          texto="EmpleaTech llena cada formulario con tu CV y tu carta, y marca lo que falta. Tú le das una última mirada y envías. Nada sale sin tu clic."
          onClick={() => elegir(false)}
        />
        <Opcion
          activa={auto === true}
          disponible={instalada}
          titulo="Postula por mí"
          texto={`EmpleaTech envía sola los formularios que quedan completos (Greenhouse, Lever y Ashby), hasta 10 al día.${faltan ? ` Las primeras ${faltan} todavía las apruebas tú.` : ""}`}
          onClick={() => elegir(true)}
        />
      </div>
      {!instalada && (
        <Aviso tono="neutro" className="mt-4">
          Para elegir el modo, instala y conecta la extensión (aquí abajo). Mientras tanto va la recomendada: «Yo reviso y envío».
        </Aviso>
      )}
    </Tarjeta>
  );
}

function Opcion({
  activa,
  disponible,
  recomendada,
  titulo,
  texto,
  onClick,
}: {
  activa: boolean;
  disponible: boolean;
  recomendada?: boolean;
  titulo: string;
  texto: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!disponible}
      aria-pressed={activa}
      className={`flex flex-col gap-2 border-2 p-4 text-left transition ${activa ? "border-texto bg-papel" : "border-linea hover:border-texto"} disabled:cursor-not-allowed disabled:opacity-60`}
    >
      <span className="flex flex-wrap items-center gap-2">
        <span className="text-lg font-extrabold tracking-tight">{titulo}</span>
        {recomendada && <span className="border border-ok/40 bg-ok/10 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wide text-ok">Recomendada</span>}
      </span>
      <span className="text-sm text-tenue">{texto}</span>
      <span className={`mt-1 font-mono text-[11px] uppercase tracking-widest ${activa ? "text-texto" : "text-tenue"}`}>{activa ? "● Activa" : "Elegir"}</span>
    </button>
  );
}
