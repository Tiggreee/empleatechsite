import { NextResponse } from "next/server";
import { ok, respuestaError } from "@/server/api";
import { cronAutorizado } from "@/server/cron";
import { enviarReportes } from "@/server/reporte";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Cada noche: a cada cuenta, cuándo, cómo y cuántas postulaciones salieron, y cuáles se trabaron. */
export async function GET(request: Request) {
  if (!cronAutorizado(request)) return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  try {
    return ok(await enviarReportes());
  } catch (error) {
    return respuestaError(error);
  }
}
