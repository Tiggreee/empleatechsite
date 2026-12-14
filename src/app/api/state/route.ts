import { sanitizarCambios } from "@/core/estado/cambios";
import { leerJson, ok, respuestaError } from "@/server/api";
import { aplicarCambios, clearState, loadState } from "@/server/app-state";
import { usuarioDeLaPeticion } from "@/server/usuario";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const MAX_BYTES_CAMBIOS = 1_000_000;

export async function GET(request: Request) {
  try {
    return ok(await loadState(await usuarioDeLaPeticion(request)));
  } catch (error) {
    return respuestaError(error);
  }
}

/** Solo lo que cambió (ver core/estado/cambios); responde con tus datos completos ya al día. */
export async function PATCH(request: Request) {
  try {
    return ok(await aplicarCambios(await usuarioDeLaPeticion(request), sanitizarCambios(await leerJson(request, MAX_BYTES_CAMBIOS))));
  } catch (error) {
    return respuestaError(error);
  }
}

export async function DELETE(request: Request) {
  try {
    await clearState(await usuarioDeLaPeticion(request));
    return ok({ ok: true });
  } catch (error) {
    return respuestaError(error);
  }
}
