import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { analizarOferta, crear } from "@/core/seguimiento/seguimiento";
import { aplicarCambios, clearState, loadState } from "./app-state";
import { entrarConGoogle, invitadosConCuenta, renovarSelloInvitado, usuarioDeSello } from "./cuenta";
import { comoUsuario, consulta, getPool } from "./db";
import { guardarSeguimiento, leerSeguimiento } from "./freelance";

/**
 * Contra un Postgres de verdad (desechable): PRUEBA_DATABASE_URL=postgres://… npm test. Borra datos de esa base, así que
 * nunca apuntes a la tuya.
 */
const url = process.env.PRUEBA_DATABASE_URL;

describe.skipIf(!url)("un usuario no puede ver ni tocar lo de otro", () => {
  const ahora = new Date();
  const cv = (texto: string) => ({ id: "cv-1", nombre: "Mi CV", texto, actualizadoEn: ahora.toISOString() });
  const textoA = "Secreta de A. Desarrolladora con experiencia en Java y Spring Boot construyendo servicios para bancos.";
  const textoB = "Persona B. Contador con experiencia en auditoría, impuestos y estados financieros para pymes.";
  const oferta = "Buscamos persona con Java. Para continuar envía tu número de tarjeta y deposita una cuota de inscripción.";
  const postulacion = (empresa: string, texto: string) =>
    crear([], { empresa, puesto: "Puesto", oferta: analizarOferta(texto, oferta, "cv-1", ahora) }, ahora, "post-1").at(0)!;

  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    execFileSync("node", ["scripts/migrate.mjs"], { env: { ...process.env, DATABASE_URL: url, DATABASE_URL_UNPOOLED: "" } });
    await clearState("a");
    await clearState("b");
    await aplicarCambios("a", { cvs: { guardar: [cv(textoA)], borrar: [] }, postulaciones: { guardar: [postulacion("De A", textoA)], borrar: [] } });
    await guardarSeguimiento("a", { upwork: "registrado" });
  }, 30_000);

  afterAll(async () => {
    await getPool().end();
    globalThis.__empleatechPool__ = undefined;
  });

  const deA = async () => {
    const e = await loadState("a");
    expect(e.perfil.cvs.map((c) => c.texto)).toEqual([textoA]);
    expect(e.postulaciones.map((p) => p.empresa)).toEqual(["De A"]);
  };

  it("cada cuenta de Google es un usuario distinto y el cupo no se rebasa", async () => {
    await getPool().query("delete from usuarios");
    const altas = await Promise.all(["1", "2", "3"].map((n) => entrarConGoogle(`sub-${n}`, `${n}@example.com`, 2)));
    const sellos = altas.filter((s): s is string => !!s);
    expect(sellos).toHaveLength(2);
    expect(await invitadosConCuenta()).toHaveLength(2);
    const n = altas.indexOf(sellos[0]) + 1;
    const id = (await usuarioDeSello(sellos[0])) as string;
    expect(id).toMatch(/^g-/);
    expect(await usuarioDeSello(sellos[1])).not.toBe(id);
    // Quien ya tiene cuenta entra aunque no quede lugar.
    expect(await entrarConGoogle(`sub-${n}`, `${n}@example.com`, 0)).toBe(sellos[0]);
    await renovarSelloInvitado(id);
    expect(await usuarioDeSello(sellos[0])).toBeNull();
    await expect(comoUsuario("a", (c) => c.query("select * from usuarios"))).rejects.toThrow(/permission denied/);
  });

  it("B no ve nada de A", async () => {
    const e = await loadState("b");
    expect(e.perfil.cvs).toEqual([]);
    expect(e.postulaciones).toEqual([]);
    expect(await leerSeguimiento("b")).not.toEqual(await leerSeguimiento("a"));
  });

  it("una consulta sin filtro solo devuelve lo propio", async () => {
    for (const tabla of ["profiles", "cvs", "job_postings", "analysis_results", "tracker_entries", "radar_flags", "vacantes", "consultas_fuente"]) {
      expect((await consulta("b", `select * from ${tabla}`, [])).rows, tabla).toEqual([]);
    }
    expect((await consulta("a", "select * from radar_flags", [])).rowCount).toBeGreaterThan(0);
  });

  it("B no puede escribir a nombre de A, ni modificarle ni borrarle nada", async () => {
    await expect(
      consulta("b", "insert into cvs (id, profile_id, nombre, texto, actualizado_en) values ('x', 'a', 'n', 't', now())", []),
    ).rejects.toThrow(/row-level security/);
    expect((await consulta("b", "update cvs set texto = 'pisado'", [])).rowCount).toBe(0);
    expect((await consulta("b", "delete from tracker_entries", [])).rowCount).toBe(0);
    await deA();
  });

  it("usar los mismos ids que A crea filas aparte, y borrar la cuenta de B no toca a A", async () => {
    await aplicarCambios("b", { cvs: { guardar: [cv(textoB)], borrar: [] }, postulaciones: { guardar: [postulacion("De B", textoB)], borrar: [] } });
    expect((await loadState("b")).perfil.cvs.map((c) => c.texto)).toEqual([textoB]);
    await deA();
    await clearState("b");
    await deA();
  });

  it("B no puede colgar sus filas de las de A", async () => {
    await aplicarCambios("b", { respuestas: undefined });
    await expect(
      consulta("b", "insert into radar_flags (profile_id, analysis_result_id, flag_key, severidad, titulo, detalle) values ('b', 'post-1', 'k', 'alta', 't', 'd')", []),
    ).rejects.toThrow(/foreign key/);
  });

  it("el rol de los usuarios no alcanza contraseñas ni intentos, y sin usuario no hay filas", async () => {
    await expect(consulta("a", "select * from acceso", [])).rejects.toThrow(/permission denied/);
    await expect(consulta("a", "select * from intentos_acceso", [])).rejects.toThrow(/permission denied/);
    await expect(comoUsuario("", async () => 1)).rejects.toThrow(/Falta el usuario/);
    expect((await consulta("nadie", "select * from cvs", [])).rows).toEqual([]);
  });
});

describe("la base solo se toca por la puerta", () => {
  // acceso e intentos son de antes de saber quién eres: son las únicas excepciones.
  const PERMITIDOS = new Set(["db.ts", "cuenta.ts", "intentos.ts"]);
  const archivos = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? archivos(join(dir, d.name)) : [join(dir, d.name)]));

  it("nadie más usa getPool ni withTransaction", () => {
    const sueltos = archivos("src")
      .filter((f) => /\.tsx?$/.test(f) && !f.endsWith(".test.ts") && !PERMITIDOS.has(f.split(/[\\/]/).at(-1)!))
      .filter((f) => /\b(getPool|withTransaction)\b|new Pool\b/.test(readFileSync(f, "utf8")));
    expect(sueltos).toEqual([]);
  });
});
