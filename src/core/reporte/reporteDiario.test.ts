import { describe, expect, it } from "vitest";
import type { Postulacion } from "../seguimiento/seguimiento";
import { armarReporte, correoDelReporte, type EventoBitacora } from "./reporteDiario";

const DESDE = new Date("2026-12-18T03:00:00Z");
const HASTA = new Date("2026-12-19T03:00:00Z");
const CLARA = "https://job-boards.greenhouse.io/clara/jobs/5317618007";
const SPIN = "https://job-boards.greenhouse.io/spin/jobs/111";

const postulacion = (empresa: string, puesto: string, url: string, postuladaEn?: string): Postulacion => ({
  id: empresa,
  empresa,
  puesto,
  url,
  estado: "postulada",
  creadaEn: "2026-12-10T00:00:00Z",
  actualizadaEn: "2026-12-18T15:00:00Z",
  postuladaEn,
  historial: [],
});

describe("reporte diario", () => {
  const postulaciones = [
    postulacion("Clara", "Senior Backend Engineer", CLARA, "2026-12-18T15:12:00Z"),
    postulacion("Aplazo", "Lead Backend Engineer", "https://jobs.ashbyhq.com/aplazo/1", "2026-12-16T15:00:00Z"),
  ];
  const bitacora: EventoBitacora[] = [
    { tipo: "trabada", fecha: "2026-12-18T14:00:00Z", url: CLARA, empresa: "Clara", puesto: "Senior Backend Engineer", motivo: "Faltan 1 campos obligatorios." },
    { tipo: "enviada", fecha: "2026-12-18T15:12:00Z", url: `${CLARA}?gh_src=x`, modo: "automatica", ia: true },
    { tipo: "trabada", fecha: "2026-12-18T16:00:00Z", url: SPIN, empresa: "Spin", puesto: "IC4 Sr Software Engineer", motivo: "Este formulario pide captcha." },
  ];

  it("cuenta solo lo de las últimas 24 h, dice cómo salió cada una y quita de trabadas las que luego se enviaron", () => {
    const r = armarReporte(postulaciones, bitacora, DESDE, HASTA);
    expect(r.enviadas).toEqual([{ fecha: "2026-12-18T15:12:00Z", empresa: "Clara", puesto: "Senior Backend Engineer", url: CLARA, modo: "automatica", ia: true }]);
    expect(r.trabadas.map((t) => t.empresa)).toEqual(["Spin"]);
  });

  it("el correo dice cuándo (hora de México), cómo y cuántas, y lista las trabadas con su liga", () => {
    const c = correoDelReporte(armarReporte(postulaciones, bitacora, DESDE, HASTA), "https://empleatech.site");
    expect(c.asunto).toBe("EmpleaTech · 18 de diciembre: llevas 2 de 100 postulaciones, 1 de hoy");
    expect(c.texto).toContain("- 09:12 · Senior Backend Engineer en Clara · se envió sola, con respuestas de tu IA");
    expect(c.texto).toContain(`- IC4 Sr Software Engineer en Spin: Este formulario pide captcha. ${SPIN}`);
    expect(c.texto).toContain("https://empleatech.site/hoy");
    expect(c.texto).toContain("Llevas 2 de tus primeras 100 postulaciones.");
    expect(c.html).toContain("<strong>Senior Backend Engineer</strong> en Clara");
  });

  it("un día sin envíos también llega, para que sepas que la app sigue viva", () => {
    const c = correoDelReporte(armarReporte([], [], DESDE, HASTA), "https://empleatech.site");
    expect(c.asunto).toBe("EmpleaTech · 18 de diciembre: llevas 0 de 100 postulaciones");
    expect(c.texto).toContain("Enviadas: 0\n- Ninguna.");
  });

  it("escapa el HTML de lo que viene de los sitios", () => {
    const b: EventoBitacora[] = [{ tipo: "trabada", fecha: "2026-12-18T16:00:00Z", url: SPIN, empresa: "<script>x</script>", puesto: "P", motivo: "m" }];
    expect(correoDelReporte(armarReporte([], b, DESDE, HASTA), "https://empleatech.site").html).not.toContain("<script>");
  });
});
