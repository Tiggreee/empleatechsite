/**
 * Cuándo puede enviarse solo un formulario y con qué límites. Si algo no está claro, no se envía: queda para ti.
 */
import { escanear, verificar } from "./dom";

export const TOPE_DIARIO = 10;
/** Los primeros envíos los apruebas con un clic; después puedes activar el automático. */
export const SUPERVISADAS = 5;
/** Dónde guarda la extensión este estado (chrome.storage.local). */
export const CLAVE_ENVIO = "envioAutomatico";
/** Dónde guarda la extensión el registro de los últimos 100 envíos (chrome.storage.local). */
export const CLAVE_BITACORA = "bitacoraEnvios";

export interface EstadoEnvio {
  auto: boolean;
  supervisadas: number;
  /** Postulaciones con respuestas de la IA que ya aprobaste (ver SUPERVISADAS_IA). */
  iaAprobadas: number;
  dia: string;
  enviadasHoy: number;
}

export function estadoDeHoy(guardado: Partial<EstadoEnvio> | undefined, ahora = new Date()): EstadoEnvio {
  const dia = `${ahora.getFullYear()}-${ahora.getMonth() + 1}-${ahora.getDate()}`;
  return {
    auto: guardado?.auto ?? false,
    supervisadas: guardado?.supervisadas ?? 0,
    iaAprobadas: guardado?.iaAprobadas ?? 0,
    dia,
    enviadasHoy: guardado?.dia === dia ? (guardado.enviadasHoy ?? 0) : 0,
  };
}

const ATS = /(^|\.)(greenhouse\.io|lever\.co|ashbyhq\.com)$/i;
/** Un captcha a la vista lo resuelve una persona. Los invisibles no piden nada salvo que el sitio sospeche. */
const CAPTCHA = ".g-recaptcha:not([data-size='invisible']), .h-captcha:not([data-size='invisible']), [class*='cf-turnstile']";
const ETIQUETA_ENVIAR = /^(submit( application)?|send application|apply|enviar( (solicitud|postulación))?)$/i;

function botonesDeEnvio(raiz: ParentNode): HTMLElement[] {
  return Array.from(raiz.querySelectorAll<HTMLElement>("button, input[type='submit']")).filter((b) => {
    if (b.closest("#empleatech-panel") || (b as HTMLButtonElement).disabled) return false;
    const etiqueta = (b.textContent || (b as HTMLInputElement).value || "").replace(/\s+/g, " ").trim();
    return ETIQUETA_ENVIAR.test(etiqueta);
  });
}

export type Decision = { puede: true; boton: HTMLElement } | { puede: false; motivo: string };

export function decidirEnvio(raiz: ParentNode, host: string, estado: EstadoEnvio): Decision {
  const no = (motivo: string): Decision => ({ puede: false, motivo });
  if (!ATS.test(host)) return no("El envío automático solo funciona en Greenhouse, Lever y Ashby.");
  if (estado.enviadasHoy >= TOPE_DIARIO) return no(`Ya van ${TOPE_DIARIO} envíos hoy.`);
  if (raiz.querySelector(CAPTCHA)) return no("Este formulario pide captcha.");
  const faltan = verificar(raiz).length;
  if (faltan) return no(`Faltan ${faltan} campos obligatorios.`);
  const cv = escanear(raiz).find((c) => c.campo === "cv");
  if (!(cv?.el as HTMLInputElement | undefined)?.files?.length) return no("No quedó adjunto el CV.");
  const botones = botonesDeEnvio(raiz);
  if (botones.length !== 1) return no("No identifico con certeza el botón de enviar.");
  return { puede: true, boton: botones[0] };
}

/** La dirección del formulario de una vacante, o null si no es de un ATS donde se pueda enviar. */
export function urlDelFormulario(url: string): string | null {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  if (u.protocol !== "https:" || !ATS.test(u.hostname)) return null;
  const ruta = u.pathname.replace(/\/+$/, "");
  // En Lever y Ashby la vacante y su formulario son páginas distintas.
  if (/(^|\.)lever\.co$/i.test(u.hostname) && !ruta.endsWith("/apply")) u.pathname = `${ruta}/apply`;
  if (/(^|\.)ashbyhq\.com$/i.test(u.hostname) && !ruta.endsWith("/application")) u.pathname = `${ruta}/application`;
  return u.toString();
}
