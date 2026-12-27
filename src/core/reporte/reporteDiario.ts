/**
 * El correo de cada noche: cuándo, cómo y cuántas postulaciones salieron, y cuáles se trabaron para que las termines.
 * Aquí solo se arma el contenido; quién lo manda y a quién está en server/reporte.ts.
 */
import { claveDePostulacion } from "../autollenado/url";
import { META_POSTULACIONES, estadisticas, type Postulacion } from "../seguimiento/seguimiento";

/** Cómo salió una postulación: sola, con tu clic en «Aprobar y enviar» o con tu propio clic en el botón del sitio. */
export type ModoEnvio = "automatica" | "aprobada" | "manual";

export interface EventoBitacora {
  tipo: "enviada" | "trabada";
  /** ISO */
  fecha: string;
  url: string;
  empresa?: string;
  puesto?: string;
  modo?: ModoEnvio;
  /** ¿Llevaba respuestas escritas por tu IA local? */
  ia?: boolean;
  /** Por qué no se pudo enviar (trabada). */
  motivo?: string;
}

export interface Enviada {
  fecha: string;
  empresa: string;
  puesto: string;
  url?: string;
  modo?: ModoEnvio;
  ia?: boolean;
}

export interface Trabada {
  fecha: string;
  empresa: string;
  puesto: string;
  url: string;
  motivo: string;
}

export interface Reporte {
  desde: Date;
  hasta: Date;
  enviadas: Enviada[];
  trabadas: Trabada[];
  /** Lo acumulado desde que empezó. */
  total: { enviadas: number; entrevistas: number; ofertas: number };
}

const dentro = (iso: string | undefined, desde: Date, hasta: Date) => {
  const t = iso ? Date.parse(iso) : NaN;
  return t >= desde.getTime() && t < hasta.getTime();
};
const clave = (url: string | undefined) => (url ? (claveDePostulacion(url) ?? url) : "");

/** Lo que pasó entre `desde` y `hasta`: las enviadas salen del tracker; cómo salieron y las trabadas, de la bitácora. */
export function armarReporte(postulaciones: Postulacion[], bitacora: EventoBitacora[], desde: Date, hasta: Date): Reporte {
  const eventos = bitacora.filter((e) => dentro(e.fecha, desde, hasta));
  const comoSalio = new Map(eventos.filter((e) => e.tipo === "enviada").map((e) => [clave(e.url), e]));
  const enviadas = postulaciones
    .filter((p) => dentro(p.postuladaEn, desde, hasta))
    .map((p): Enviada => {
      const e = comoSalio.get(clave(p.url));
      return { fecha: p.postuladaEn as string, empresa: p.empresa, puesto: p.puesto, url: p.url, modo: e?.modo, ia: e?.ia };
    })
    .sort((a, b) => a.fecha.localeCompare(b.fecha));
  const yaSalieron = new Set([...enviadas.map((e) => clave(e.url)), ...comoSalio.keys()]);
  // Una trabada que luego enviaste ya no te toca; si se trabó dos veces, cuenta la última.
  const trabadas = new Map<string, Trabada>();
  for (const e of eventos) {
    if (e.tipo !== "trabada" || yaSalieron.has(clave(e.url))) continue;
    trabadas.set(clave(e.url), { fecha: e.fecha, empresa: e.empresa || "Empresa", puesto: e.puesto || "Vacante", url: e.url, motivo: e.motivo || "No se pudo enviar." });
  }
  const s = estadisticas(postulaciones, hasta);
  return { desde, hasta, total: { enviadas: s.postuladas, entrevistas: s.entrevistas, ofertas: s.ofertas }, enviadas, trabadas: [...trabadas.values()].sort((a, b) => a.fecha.localeCompare(b.fecha)) };
}

const MODO: Record<ModoEnvio, string> = { automatica: "se envió sola", aprobada: "la aprobaste tú", manual: "la enviaste tú" };
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] as string);

export interface Correo {
  asunto: string;
  texto: string;
  html: string;
}

/** El correo en texto y en HTML sencillo. Las horas van en la zona de México salvo que se diga otra. */
export function correoDelReporte(r: Reporte, urlApp: string, zona = "America/Mexico_City"): Correo {
  const dia = r.hasta.toLocaleDateString("es-MX", { timeZone: zona, day: "numeric", month: "long" });
  const hora = (iso: string) => new Date(iso).toLocaleTimeString("es-MX", { timeZone: zona, hour: "2-digit", minute: "2-digit", hour12: false });
  const n = r.enviadas.length;

  const { total } = r;
  // El asunto lleva el total: así se ve el avance sin abrir el correo.
  const asunto = `EmpleaTech · ${dia}: llevas ${total.enviadas}${total.enviadas < META_POSTULACIONES ? ` de ${META_POSTULACIONES}` : ""} postulaciones${n ? `, ${n} de hoy` : ""}`;
  const llevas = [
    `Llevas ${total.enviadas}${total.enviadas < META_POSTULACIONES ? ` de tus primeras ${META_POSTULACIONES}` : ""} postulaciones`,
    ...(total.entrevistas ? [`${total.entrevistas} entrevista${total.entrevistas === 1 ? "" : "s"}`] : []),
    ...(total.ofertas ? [`${total.ofertas} oferta${total.ofertas === 1 ? "" : "s"}`] : []),
  ].join(" · ");

  const comoFue = (e: Enviada) => [e.modo ? MODO[e.modo] : "", e.ia ? "con respuestas de tu IA" : ""].filter(Boolean).join(", ");
  const lineasEnviadas = r.enviadas.map((e) => `- ${hora(e.fecha)} · ${e.puesto} en ${e.empresa}${comoFue(e) ? ` · ${comoFue(e)}` : ""}`);
  const lineasTrabadas = r.trabadas.map((t) => `- ${t.puesto} en ${t.empresa}: ${t.motivo} ${t.url}`);
  const texto = [
    `${llevas}.`,
    `Resumen de las últimas 24 horas (${dia}).`,
    "",
    `Enviadas: ${n}`,
    ...(n ? lineasEnviadas : ["- Ninguna."]),
    "",
    `Se trabaron: ${r.trabadas.length}${r.trabadas.length ? " (estas las terminas tú)" : ""}`,
    ...(r.trabadas.length ? lineasTrabadas : ["- Ninguna."]),
    "",
    `Tu lista de mañana: ${urlApp}/hoy`,
  ].join("\n");

  const li = (s: string) => `<li>${s}</li>`;
  const html = [
    `<p><strong>${llevas}.</strong></p>`,
    `<p>Resumen de las últimas 24 horas (${esc(dia)}).</p>`,
    `<h3>Enviadas: ${n}</h3>`,
    `<ul>${n ? r.enviadas.map((e) => li(`${esc(hora(e.fecha))} · <strong>${esc(e.puesto)}</strong> en ${esc(e.empresa)}${comoFue(e) ? ` · ${esc(comoFue(e))}` : ""}`)).join("") : li("Ninguna.")}</ul>`,
    `<h3>Se trabaron: ${r.trabadas.length}${r.trabadas.length ? " (estas las terminas tú)" : ""}</h3>`,
    `<ul>${r.trabadas.length ? r.trabadas.map((t) => li(`<strong>${esc(t.puesto)}</strong> en ${esc(t.empresa)}: ${esc(t.motivo)} <a href="${esc(t.url)}">abrir</a>`)).join("") : li("Ninguna.")}</ul>`,
    `<p><a href="${esc(urlApp)}/hoy">Abrir mi lista</a></p>`,
  ].join("\n");
  return { asunto, texto, html };
}
