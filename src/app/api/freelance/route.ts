import { leerJson, ok, respuestaError } from "@/server/api";
import { guardarSeguimiento, leerSeguimiento } from "@/server/freelance";
import { usuarioDeLaPeticion } from "@/server/usuario";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    return ok({ seguimiento: await leerSeguimiento(await usuarioDeLaPeticion(request)) });
  } catch (error) {
    return respuestaError(error);
  }
}

/** Guarda en qué plataformas freelance ya te registraste. */
export async function PUT(request: Request) {
  try {
    const body = await leerJson(request, 5_000);
    return ok({ seguimiento: await guardarSeguimiento(await usuarioDeLaPeticion(request), body.seguimiento) });
  } catch (error) {
    return respuestaError(error);
  }
}
