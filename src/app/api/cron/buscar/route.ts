import { NextResponse } from "next/server";
import { ok, respuestaError } from "@/server/api";
import { cronAutorizado } from "@/server/cron";
import { olvidarIntentosViejos } from "@/server/intentos";
import { buscarAhora } from "@/server/vacantes";
import { APP_PROFILE_ID } from "@/config/app";
import { invitadosConCuenta } from "@/server/cuenta";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// Consultar varias plataformas en paralelo puede tardar; cada una tiene su propio tiempo límite.
export const maxDuration = 60;

/** Búsqueda diaria: al abrir la app ya tienes vacantes y proyectos nuevos, puntuados contra tu CV. */
export async function GET(request: Request) {
  if (!cronAutorizado(request)) return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  try {
    await olvidarIntentosViejos();
    const inicio = Date.now();
    const r = await buscarAhora(APP_PROFILE_ID).catch((error: unknown) => error as Error);
    // Las demás cuentas, mientras quede tiempo; el fallo de una no detiene al resto.
    let invitados = 0;
    for (const usuario of await invitadosConCuenta()) {
      if (Date.now() - inicio > 40_000) break;
      try {
        await buscarAhora(usuario);
        invitados++;
      } catch (error) {
        console.error(error);
      }
    }
    if (r instanceof Error) throw r;
    return ok({ nuevas: r.nuevas, invitados, fuentes: r.reporte.map((f) => ({ fuente: f.fuente, estado: f.estado, aceptadas: f.aceptadas })) });
  } catch (error) {
    return respuestaError(error);
  }
}
