import type { PerfilJson } from "../perfil/estructurado";
import type { Respuestas } from "../perfil/respuestas";
import { AJUSTES_COLA_INICIALES } from "./cola";
import { MAX_EMPRESAS, MAX_FUENTES_ACTIVAS, esFuenteFreelance, type Consulta, type FuenteDeEmpresas } from "./fuentes";
import { FUENTES, type FuenteId } from "./vacante";

export interface PreferenciasBusqueda {
  /** Hasta MAX_FUENTES_ACTIVAS plataformas de empleo activas, más las de proyectos freelance que quieras. */
  fuentes: FuenteId[];
  palabras: string[];
  soloRemoto: boolean;
  /** Ocultar becas, prácticas y puestos junior. */
  ocultarEntrada: boolean;
  empresas: Record<FuenteDeEmpresas, string[]>;
  /** Tope de vacantes nuevas por plataforma en cada búsqueda. */
  maxPorFuente: number;
  /** Vacantes del día: cuántos empleos y cuántas propuestas freelance al día, y cuántas como máximo de una misma plataforma. */
  metaDiaria: number;
  metaFreelance: number;
  topePorFuente: number;
  /** Con qué versión de la lista inicial de empresas se guardaron (ver sumarNovedades). */
  catalogoEmpresas?: number;
}

/** Súbela al agregar empresas o plataformas a la lista inicial: quien ya guardó sus preferencias las recibe una sola vez. */
const CATALOGO_EMPRESAS = 3;

/** Lo que se agregó a la lista inicial en una versión del catálogo. */
export interface Novedad {
  version: number;
  empresas: Partial<Record<FuenteDeEmpresas, string[]>>;
  fuentes?: FuenteId[];
}

/**
 * Suma a unas preferencias guardadas con una lista anterior las empresas y plataformas agregadas después. Respeta lo que
 * quitaste (solo entra lo posterior a tu versión) y no rellena una plataforma que dejaste sin empresas.
 */
export function sumarNovedades(guardadas: unknown, novedades: Novedad[]): unknown {
  if (typeof guardadas !== "object" || guardadas === null) return guardadas;
  const o = guardadas as { catalogoEmpresas?: unknown; fuentes?: unknown; empresas?: Partial<Record<FuenteDeEmpresas, unknown>> };
  if (o.catalogoEmpresas === CATALOGO_EMPRESAS || !o.empresas) return guardadas;
  const tuVersion = typeof o.catalogoEmpresas === "number" ? o.catalogoEmpresas : 1;
  const pendientes = novedades.filter((n) => n.version > tuVersion);
  const empresas = { ...o.empresas };
  for (const k of Object.keys(empresas) as FuenteDeEmpresas[]) {
    const tuyas = empresas[k];
    if (Array.isArray(tuyas) && tuyas.length) empresas[k] = [...new Set([...tuyas, ...pendientes.flatMap((n) => n.empresas[k] ?? [])])];
  }
  const fuentes = Array.isArray(o.fuentes) ? [...new Set([...o.fuentes, ...pendientes.flatMap((n) => n.fuentes ?? [])])] : o.fuentes;
  return { ...o, empresas, fuentes };
}

/** Todas las gratuitas con vacantes para LatAm: elegir plataformas es opcional, no un requisito para tener una buena lista. */
export const FUENTES_INICIALES: FuenteId[] = ["getonboard", "jobicy", "remotive", "remoteok", "greenhouse", "lever", "ashby"];

const TOKEN = /^[a-z0-9][a-z0-9_-]{0,79}$/;

function lista(x: unknown, max: number, largo: number): string[] {
  return Array.isArray(x)
    ? [...new Set(x.filter((s): s is string => typeof s === "string").map((s) => s.trim()).filter((s) => s && s.length <= largo))].slice(0, max)
    : [];
}

export function sanitizarPreferencias(crudo: unknown, porDefecto: PreferenciasBusqueda): PreferenciasBusqueda {
  if (typeof crudo !== "object" || crudo === null) return porDefecto;
  const o = crudo as Record<string, unknown>;
  const validas = Array.isArray(o.fuentes) ? [...new Set(o.fuentes.filter((f): f is FuenteId => (FUENTES as readonly string[]).includes(f as string)))] : null;
  // El tope aplica a las plataformas de empleo; los proyectos freelance son un extra aparte.
  const fuentes = validas ? [...validas.filter((f) => !esFuenteFreelance(f)).slice(0, MAX_FUENTES_ACTIVAS), ...validas.filter(esFuenteFreelance)] : porDefecto.fuentes;
  const e = (typeof o.empresas === "object" && o.empresas !== null ? o.empresas : {}) as Record<string, unknown>;
  const tokens = (k: FuenteDeEmpresas) => (Array.isArray(e[k]) ? lista(e[k], MAX_EMPRESAS, 80).map((t) => t.toLowerCase()).filter((t) => TOKEN.test(t)) : porDefecto.empresas[k]);
  const entero = (x: unknown, def: number, min: number, maxV: number) =>
    Math.max(min, Math.min(maxV, typeof x === "number" && Number.isFinite(x) ? Math.round(x) : def));
  const max = entero(o.maxPorFuente, porDefecto.maxPorFuente, 5, 200);
  return {
    fuentes,
    palabras: Array.isArray(o.palabras) ? lista(o.palabras, 12, 60) : porDefecto.palabras,
    soloRemoto: typeof o.soloRemoto === "boolean" ? o.soloRemoto : porDefecto.soloRemoto,
    ocultarEntrada: typeof o.ocultarEntrada === "boolean" ? o.ocultarEntrada : porDefecto.ocultarEntrada,
    empresas: { greenhouse: tokens("greenhouse"), lever: tokens("lever"), ashby: tokens("ashby") },
    maxPorFuente: max,
    metaDiaria: entero(o.metaDiaria, porDefecto.metaDiaria, 1, 100),
    metaFreelance: entero(o.metaFreelance, porDefecto.metaFreelance, 0, 50),
    topePorFuente: entero(o.topePorFuente, porDefecto.topePorFuente, 1, 50),
    catalogoEmpresas: CATALOGO_EMPRESAS,
  };
}

/** Palabras de búsqueda sacadas del perfil: el título profesional y los puestos recientes. */
export function palabrasDelPerfil(perfil: PerfilJson | undefined): string[] {
  if (!perfil) return [];
  const titulos = [perfil.basics.label, ...perfil.work.slice(0, 2).map((w) => w.position)].filter((t): t is string => !!t);
  // «Desarrolladora Backend Senior» → «Desarrolladora Backend»: los niveles filtran de más.
  const limpio = titulos.map((t) =>
    t
      .replace(/(^|\s)(sr|senior|jr|junior|semi[- ]?senior|ssr|lead|l[ií]der|principal|staff)\.?(?=\s|$)/gi, " ")
      .replace(/\s+/g, " ")
      .trim(),
  );
  return [...new Set(limpio.filter((t) => t.length >= 3))].slice(0, 3);
}

/**
 * Lo que se busca: los puestos que escribiste más el de tu CV activo. Los guardados salieron del CV de ese día; si subes
 * otro con un puesto distinto, también se busca ese sin que tengas que volver a escribirlo.
 */
export function palabrasConElCv(guardadas: string[], perfil: PerfilJson | undefined): string[] {
  const delCv = perfil ? palabrasDelPerfil({ ...perfil, work: perfil.work.slice(0, 1) }) : [];
  return [...new Set([...guardadas, ...delCv])];
}

/** `respuestas` ya completadas con tu CV (respuestasConElCv): los años de experiencia deciden si se ocultan los puestos de entrada. */
export function preferenciasIniciales(perfil: PerfilJson | undefined, respuestas: Respuestas, empresas: Record<FuenteDeEmpresas, string[]>): PreferenciasBusqueda {
  const anios = respuestas.aniosExperiencia;
  return {
    fuentes: FUENTES_INICIALES,
    palabras: palabrasDelPerfil(perfil),
    soloRemoto: respuestas.modalidades.length > 0 && respuestas.modalidades.every((m) => m === "remoto"),
    // Con 3 años o más de experiencia, las becas y los puestos junior solo llenan la lista; se pueden volver a mostrar.
    ocultarEntrada: anios !== undefined && anios >= 3,
    empresas,
    maxPorFuente: 60,
    metaDiaria: AJUSTES_COLA_INICIALES.metaDiaria,
    metaFreelance: AJUSTES_COLA_INICIALES.metaFreelance,
    topePorFuente: AJUSTES_COLA_INICIALES.topePorFuente,
    catalogoEmpresas: CATALOGO_EMPRESAS,
  };
}

export function consultaDe(p: PreferenciasBusqueda, respuestas: Respuestas): Consulta {
  return { palabras: p.palabras, soloRemoto: p.soloRemoto, ocultarEntrada: p.ocultarEntrada, paises: respuestas.paisesAutorizado, empresas: p.empresas, maxPorFuente: p.maxPorFuente };
}
