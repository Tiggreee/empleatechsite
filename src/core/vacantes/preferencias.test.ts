import { describe, expect, it } from "vitest";
import { leerPerfil } from "../perfil/estructurado";
import { sanitizarRespuestas } from "../perfil/respuestas";
import { MAX_EMPRESAS } from "./fuentes";
import { FUENTES_INICIALES, consultaDe, palabrasConElCv, palabrasDelPerfil, preferenciasIniciales, sanitizarPreferencias, sumarNovedades, type Novedad } from "./preferencias";

const EMPRESAS = { greenhouse: ["gitlab"], lever: [], ashby: [] };

describe("preferencias de búsqueda", () => {
  it("las palabras salen del perfil sin niveles de seniority", () => {
    const { perfil } = leerPerfil("Ana Torres\nDesarrolladora Backend Senior\n\nExperiencia\nSr. Data Engineer — Acme\n2020 - 2023\n- ETL");
    expect(palabrasDelPerfil(perfil)).toEqual(["Desarrolladora Backend", "Data Engineer"]);
  });

  it("al activar otro CV también se busca su puesto, sin volver a escribirlo", () => {
    const { perfil } = leerPerfil("ANA TORRES\n\nFull Stack & AI Engineer | LLM Apps, Local LLMs | Java/Spring Boot, React/TypeScript | English C2\n\nExperiencia\nSoftware Engineer — Acme\n2024 - Presente\n- APIs\n\nSales Lead — Otra\n2020 - 2023\n- Ventas");
    expect(palabrasConElCv(["Java Developer"], perfil)).toEqual(["Java Developer", "Full Stack & AI Engineer", "Software Engineer"]);
    expect(palabrasConElCv(["Java Developer"], undefined)).toEqual(["Java Developer"]);
  });

  it("valores iniciales: las plataformas gratuitas, solo remoto si solo acepta remoto", () => {
    const p = preferenciasIniciales(undefined, sanitizarRespuestas({ modalidades: ["remoto"] }), EMPRESAS);
    expect(p.fuentes).toEqual(FUENTES_INICIALES);
    expect(p.soloRemoto).toBe(true);
    expect(preferenciasIniciales(undefined, sanitizarRespuestas({ modalidades: ["remoto", "hibrido"] }), EMPRESAS).soloRemoto).toBe(false);
  });

  it("quita las fuentes que no existen, limpia tableros y acota el máximo por fuente", () => {
    const base = preferenciasIniciales(undefined, sanitizarRespuestas({}), EMPRESAS);
    const p = sanitizarPreferencias({ fuentes: ["remotive", "x", "jobicy", "lever", "ashby", "adzuna", "jooble", "remotive"], empresas: { lever: ["Toptal", "../x"] }, maxPorFuente: 9999 }, base);
    expect(p.fuentes).toEqual(["remotive", "jobicy", "lever", "ashby", "adzuna", "jooble"]);
    expect(p.empresas.lever).toEqual(["toptal"]);
    expect(p.empresas.greenhouse).toEqual(["gitlab"]);
    expect(p.maxPorFuente).toBe(200);
  });

  it("quien ya guardó sus preferencias recibe las empresas y plataformas nuevas una sola vez, sin recuperar las que quitó", () => {
    const base = preferenciasIniciales(undefined, sanitizarRespuestas({}), EMPRESAS);
    const nuevas: Novedad[] = [
      { version: 2, empresas: { greenhouse: ["canonical"], lever: ["metabase"], ashby: ["nubank"] } },
      { version: 3, empresas: { greenhouse: ["datadog"] }, fuentes: ["ashby"] },
    ];
    const vieja = { fuentes: ["greenhouse"], empresas: { greenhouse: ["wizeline"], lever: [], ashby: ["kueski", "nubank"] } };
    const p = sanitizarPreferencias(sumarNovedades(vieja, nuevas), base);
    expect(p.fuentes).toEqual(["greenhouse", "ashby"]);
    expect(p.empresas).toEqual({ greenhouse: ["wizeline", "canonical", "datadog"], lever: [], ashby: ["kueski", "nubank"] });
    // Ya guardada con la lista actual: quitar una de las nuevas es definitivo.
    const sinCanonical = { ...p, empresas: { ...p.empresas, greenhouse: ["wizeline"] } };
    expect(sumarNovedades(sinCanonical, nuevas)).toBe(sinCanonical);
    // Quien tenía la versión 2 y quitó canonical solo recibe lo de la 3.
    const v2 = sanitizarPreferencias(sumarNovedades({ ...sinCanonical, catalogoEmpresas: 2 }, nuevas), base);
    expect(v2.empresas.greenhouse).toEqual(["wizeline", "datadog"]);
  });

  it("caben más de 25 tableros por plataforma, hasta el máximo", () => {
    const base = preferenciasIniciales(undefined, sanitizarRespuestas({}), EMPRESAS);
    const muchas = Array.from({ length: MAX_EMPRESAS + 5 }, (_, i) => `empresa${i}`);
    expect(sanitizarPreferencias({ empresas: { greenhouse: muchas } }, base).empresas.greenhouse).toHaveLength(MAX_EMPRESAS);
  });

  it("la consulta usa los países donde puedes trabajar", () => {
    const r = sanitizarRespuestas({ paisesAutorizado: ["MX"] });
    expect(consultaDe(preferenciasIniciales(undefined, r, EMPRESAS), r).paises).toEqual(["MX"]);
  });
});
