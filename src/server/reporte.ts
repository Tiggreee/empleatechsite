import { APP_PROFILE_ID } from "@/config/app";
import { SITIO } from "@/content/sitio";
import { cvActivo, estructuradoDe } from "@/core/perfil/perfil";
import { armarReporte, correoDelReporte } from "@/core/reporte/reporteDiario";
import { loadState } from "./app-state";
import { leerBitacora } from "./bitacora";
import { correoConfigurado, enviarCorreo } from "./correo";
import { correosDeInvitados } from "./cuenta";

const DIA_MS = 24 * 60 * 60 * 1000;

/**
 * A quién le llega el reporte. Las cuentas de Google, a su correo de Google. El dueño entra con contraseña y no tiene
 * correo de cuenta: a REPORTE_PARA si está definido; si no, al correo de su CV.
 */
async function destinatarios(): Promise<{ usuario: string; correo: string }[]> {
  const invitados = await correosDeInvitados();
  let dueno = process.env.REPORTE_PARA?.trim() ?? "";
  if (!dueno) {
    const cv = cvActivo((await loadState(APP_PROFILE_ID)).perfil);
    dueno = cv ? (estructuradoDe(cv).basics.email ?? "") : "";
  }
  return [...(dueno ? [{ usuario: APP_PROFILE_ID, correo: dueno }] : []), ...invitados];
}

export interface ResultadoReportes {
  enviados: number;
  fallidos: number;
  motivo?: string;
}

/** El correo de la noche para cada cuenta: lo de las últimas 24 horas. El fallo de una no detiene a las demás. */
export async function enviarReportes(ahora = new Date()): Promise<ResultadoReportes> {
  if (!correoConfigurado()) return { enviados: 0, fallidos: 0, motivo: "Falta configurar el SMTP en el servidor." };
  const desde = new Date(ahora.getTime() - DIA_MS);
  let enviados = 0;
  let fallidos = 0;
  for (const { usuario, correo } of await destinatarios()) {
    try {
      const [{ postulaciones }, bitacora] = await Promise.all([loadState(usuario), leerBitacora(usuario)]);
      const c = correoDelReporte(armarReporte(postulaciones, bitacora, desde, ahora), SITIO);
      await enviarCorreo(correo, c.asunto, c.texto, c.html);
      enviados++;
    } catch (error) {
      console.error(error);
      fallidos++;
    }
  }
  return { enviados, fallidos };
}
