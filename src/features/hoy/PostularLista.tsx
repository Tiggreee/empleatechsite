"use client";

import { useEffect, useState } from "react";
import { urlDelFormulario } from "@/core/autollenado/envioAuto";
import { Boton } from "@/ui/ui";

const APP = "empleatech-app";
const EXTENSION = "empleatech-extension";

/** Abre los formularios de la lista de hoy, de uno en uno, para que la extensión los llene y envíe. */
export default function PostularLista({ urls }: { urls: string[] }) {
  const [disponible, setDisponible] = useState(false);
  const [estado, setEstado] = useState("");
  const formularios = urls.filter((u) => urlDelFormulario(u));

  useEffect(() => {
    const escuchar = (e: MessageEvent) => {
      if (e.source !== window || e.origin !== window.location.origin || e.data?.fuente !== EXTENSION) return;
      if (e.data.tipo === "lista") setDisponible(e.data.postula === true);
      if (e.data.tipo === "lista-abierta") setEstado(e.data.ok ? `Abriendo ${e.data.total}, de una en una.` : e.data.error);
    };
    window.addEventListener("message", escuchar);
    window.postMessage({ fuente: APP, tipo: "hola" }, window.location.origin);
    return () => window.removeEventListener("message", escuchar);
  }, []);

  if (!disponible || !formularios.length) return null;

  return (
    <>
      <Boton onClick={() => window.postMessage({ fuente: APP, tipo: "postular-lista", urls: formularios }, window.location.origin)}>
        Postular mi lista ({formularios.length})
      </Boton>
      {estado && (
        <p role="status" className="basis-full text-sm text-tenue">
          {estado}
        </p>
      )}
    </>
  );
}
