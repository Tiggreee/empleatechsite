import { ok, respuestaError } from "@/server/api";
import { calcularAprendizaje } from "@/server/aprendizaje";
import { usuarioDeLaPeticion } from "@/server/usuario";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    return ok(await calcularAprendizaje(await usuarioDeLaPeticion(request)));
  } catch (error) {
    return respuestaError(error);
  }
}
