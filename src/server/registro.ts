import { galletaDe } from "./dosPasos";
import { secretoDeSesion } from "./sesion";
import { cifrar, descifrar } from "./totp";

/**
 * Entre volver de Google y aceptar el aviso de privacidad, la identidad viaja en una galleta cifrada del propio navegador
 * (15 minutos). Así no se guarda nada en la base de quien decide no aceptar.
 */
export const COOKIE_REGISTRO = "et_registro";
export const DURACION_REGISTRO = 15 * 60;

export interface RegistroPendiente {
  sub: string;
  correo: string;
  nueva: boolean;
}

export function guardarRegistro(r: RegistroPendiente, ahoraMs = Date.now()): string {
  return cifrar(Buffer.from(JSON.stringify({ ...r, vence: ahoraMs + DURACION_REGISTRO * 1000, para: "registro" })), secretoDeSesion());
}

export function leerRegistro(request: Request, ahoraMs = Date.now()): RegistroPendiente | null {
  const galleta = galletaDe(request, COOKIE_REGISTRO);
  if (!galleta) return null;
  try {
    const r = JSON.parse(descifrar(galleta, secretoDeSesion())?.toString("utf8") ?? "null") as (RegistroPendiente & { vence: number; para: string }) | null;
    if (!r || r.para !== "registro" || !(r.vence > ahoraMs) || !r.sub || !r.correo) return null;
    return { sub: r.sub, correo: r.correo, nueva: r.nueva === true };
  } catch {
    return null;
  }
}
