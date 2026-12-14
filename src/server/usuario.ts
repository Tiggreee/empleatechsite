import { APP_PROFILE_ID } from "@/config/app";
import { ErrorHttp } from "./api";
import { usuarioDeSello } from "./cuenta";
import { galletaDe } from "./dosPasos";
import { COOKIE_SESION, accesoConContrasena, leerToken, secretoDeSesion, type TipoToken } from "./sesion";

/**
 * De quién son los datos de esta petición: de la sesión verificada, nunca de algo que el navegador diga que es.
 * `extension` admite además el token de la extensión (solo para su ruta). En tu computadora no hay sesión.
 */
export async function usuarioDeLaPeticion(request: Request, { extension = false } = {}): Promise<string> {
  if (!accesoConContrasena()) return APP_PROFILE_ID;
  const secreto = secretoDeSesion();
  const candidatos: [string | undefined, TipoToken][] = [[galletaDe(request, COOKIE_SESION), "sesion"]];
  if (extension) candidatos.unshift([request.headers.get("authorization")?.replace(/^Bearer\s+/i, ""), "extension"]);
  for (const [token, tipo] of candidatos) {
    const leido = await leerToken(token, tipo, secreto);
    const usuario = leido && (await usuarioDeSello(leido.sello));
    if (usuario) return usuario;
  }
  throw new ErrorHttp(401, "Inicia sesión.");
}
