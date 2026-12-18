import type { EventoBitacora, ModoEnvio } from "@/core/reporte/reporteDiario";
import { consulta } from "./db";

/** Suficiente para varias semanas al tope de 10 envíos diarios. */
const MAX_EVENTOS = 300;
const MODOS = new Set<ModoEnvio>(["automatica", "aprobada", "manual"]);
const texto = (x: unknown, max: number) => (typeof x === "string" ? x.trim().slice(0, max) : "");

export async function leerBitacora(usuario: string): Promise<EventoBitacora[]> {
  const { rows } = await consulta(usuario, `select bitacora_json from profiles where id = $1`, [usuario]);
  const crudo = rows[0]?.bitacora_json;
  return Array.isArray(crudo) ? (crudo as EventoBitacora[]) : [];
}

/** Agrega un evento. Lo que llega de la extensión se limpia aquí: tipos conocidos y textos con tope. */
export async function anotarEnBitacora(usuario: string, e: { tipo: EventoBitacora["tipo"]; url: string; empresa?: unknown; puesto?: unknown; modo?: unknown; ia?: unknown; motivo?: unknown }, ahora = new Date()) {
  const evento: EventoBitacora = { tipo: e.tipo, fecha: ahora.toISOString(), url: e.url.slice(0, 2000) };
  const empresa = texto(e.empresa, 200);
  const puesto = texto(e.puesto, 300);
  const motivo = texto(e.motivo, 300);
  if (empresa) evento.empresa = empresa;
  if (puesto) evento.puesto = puesto;
  if (motivo) evento.motivo = motivo;
  if (typeof e.modo === "string" && MODOS.has(e.modo as ModoEnvio)) evento.modo = e.modo as ModoEnvio;
  if (typeof e.ia === "boolean") evento.ia = e.ia;
  const todos = [...(await leerBitacora(usuario)), evento].slice(-MAX_EVENTOS);
  await consulta(usuario, `update profiles set bitacora_json = $2::jsonb where id = $1`, [usuario, JSON.stringify(todos)]);
}
