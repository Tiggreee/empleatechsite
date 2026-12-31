import { existsSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolveRobots } from "next/dist/build/webpack/loaders/metadata/resolve-route-data.js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import robots from "../src/app/robots.ts";
import sitemap from "../src/app/sitemap.ts";
import { esPaginaDePresentacion } from "../src/config/rutas.ts";
import { parseRobots, permitido } from "./robots.mjs";

const APP = fileURLToPath(new URL("../src/app/", import.meta.url));
const PAGINAS = readdirSync(APP).filter((d) => existsSync(`${APP}${d}/page.tsx`)).map((d) => `/${d}`);
const BUSCADORES = ["Googlebot", "Bingbot", "GPTBot", "ClaudeBot", "PerplexityBot", "OAI-SearchBot", "Claude-User", "OtroBot"];

describe("buscadores en el sitio publicado (con contraseña)", () => {
  beforeEach(() => vi.stubEnv("EMPLEATECH_AUTH", "1"));
  afterEach(() => vi.unstubAllEnvs());
  const reglas = () => parseRobots(resolveRobots(robots()));

  it.each(BUSCADORES)("%s puede leer la raíz, la presentación y lo que necesita para verla", (bot) => {
    for (const ruta of ["/", "/conoce", "/privacidad", "/terminos", "/sitemap.xml", "/opengraph-image", "/_next/static/chunks/a.css"]) {
      expect(permitido(reglas(), bot, ruta), ruta).toBe(true);
    }
  });

  it.each(BUSCADORES)("%s no visita las páginas privadas ni las APIs, tampoco una página nueva", (bot) => {
    const privadas = PAGINAS.filter((p) => !esPaginaDePresentacion(p));
    expect(privadas.length).toBeGreaterThan(0);
    for (const ruta of [...privadas, "/api/state"]) expect(permitido(reglas(), bot, ruta), ruta).toBe(false);
  });

  it("robots.txt apunta al sitemap y el sitemap solo lleva páginas que se pueden leer", () => {
    expect(resolveRobots(robots())).toMatch(/^Sitemap: https?:\/\/.+\/sitemap\.xml$/m);
    const rutas = sitemap().map((p) => new URL(p.url).pathname);
    expect(rutas).toEqual(PAGINAS.filter(esPaginaDePresentacion));
    for (const ruta of rutas) expect(permitido(reglas(), "Googlebot", ruta), ruta).toBe(true);
  });
});
