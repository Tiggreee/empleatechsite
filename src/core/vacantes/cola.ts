import type { Postulacion } from "../seguimiento/seguimiento";
import type { VacantePuntuada } from "./busqueda";
import { FUENTES_DE_EMPRESAS, abreLaSolicitud, tableroDe, type FuenteId, type Vacante } from "./vacante";

export interface AjustesCola {
  /** Cuántos empleos quieres postular al día. */
  metaDiaria: number;
  /** Cuántas propuestas freelance al día (0: ninguna). */
  metaFreelance: number;
  /** Tope por plataforma, para no depender de una sola fuente. */
  topePorFuente: number;
}

/**
 * 10 empleos y 5 propuestas freelance al día: cada una lleva CV y carta (o propuesta) a la medida y hay que revisarlas;
 * con metas grandes se cuelan las que casi no encajan.
 */
export const AJUSTES_COLA_INICIALES: AjustesCola = { metaDiaria: 10, metaFreelance: 5, topePorFuente: 10 };

/**
 * Afinidad mínima para entrar a la lista del día. Por debajo quedan las que piden años, nivel o lenguajes que no tienes
 * (ver los topes de puntuar, el más alto de 55): se pueden ver en Vacantes, pero nunca completan la meta. Mejor una lista corta que relleno.
 */
export const AFINIDAD_MINIMA = 56;

/** Plataformas de proyectos: una postulación a una de ellas cuenta para la meta de freelance. */
const HOSTS_FREELANCE = /(^|\.)(freelancer\.com|usebraintrust\.com|workana\.com|upwork\.com)$/i;

export function esPostulacionFreelance(p: Postulacion): boolean {
  if (!p.url) return false;
  try {
    return HOSTS_FREELANCE.test(new URL(p.url).hostname);
  } catch {
    return false;
  }
}

const EN_PROCESO = new Set(["postulada", "entrevista", "oferta"]);
/** «Spin - Job Board», «Job Board Spin» y «Spin Careers» son la misma empresa con varios tableros. */
const mismaEmpresa = (nombre: string) =>
  nombre
    .toLowerCase()
    .replace(/\b(job board|careers?|jobs)\b/g, " ")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim() || nombre.trim().toLowerCase();

/** La extensión sabe llenar y enviar su formulario; en las demás plataformas se llena a mano. */
const laLlenaLaExtension = (v: Vacante) => (FUENTES_DE_EMPRESAS as readonly string[]).includes(v.ats ?? v.fuente);

/** La postulación que sigue en proceso con esa empresa: mandar otra mientras tanto juega en tu contra. */
export function postulacionEnProceso(postulaciones: Postulacion[], empresa: string): Postulacion | undefined {
  const e = mismaEmpresa(empresa);
  return e && e !== "empresa" ? postulaciones.find((p) => EN_PROCESO.has(p.estado) && mismaEmpresa(p.empresa) === e) : undefined;
}

/** Mismo día calendario en la zona horaria de quien usa la app. */
export function esMismoDia(iso: string, hoy: Date): boolean {
  const d = new Date(iso);
  return d.getFullYear() === hoy.getFullYear() && d.getMonth() === hoy.getMonth() && d.getDate() === hoy.getDate();
}

const hoyMismo = (postulaciones: Postulacion[], hoy: Date) => postulaciones.filter((p) => p.postuladaEn && esMismoDia(p.postuladaEn, hoy));

export function enviadasHoy(postulaciones: Postulacion[], hoy: Date): number {
  return hoyMismo(postulaciones, hoy).length;
}

export function enviadasHoyPorTipo(postulaciones: Postulacion[], hoy: Date): { empleos: number; freelance: number } {
  const hechas = hoyMismo(postulaciones, hoy);
  const freelance = hechas.filter(esPostulacionFreelance).length;
  return { empleos: hechas.length - freelance, freelance };
}

export interface Avance {
  enviadas: number;
  meta: number;
}

export interface Cola {
  items: VacantePuntuada[];
  enviadasHoy: number;
  faltanHoy: number;
  empleos: Avance;
  freelance: Avance;
}

/**
 * Las mejores vacantes para hoy: sin las que conviene descartar, con un tope por plataforma y hasta completar cada meta
 * (empleos y proyectos freelance por separado). Solo entran las que abren la solicitud de la empresa: ninguna que
 * mande a la página de un intermediario (ver abreLaSolicitud). Primero van los empleos que llena la extensión, que se
 * envían en minutos; los que se llenan a mano completan la meta. Si no alcanzan las que encajan
 * (AFINIDAD_MINIMA), la lista sale más corta que la meta.
 */
export function armarCola(vacantes: VacantePuntuada[], postulaciones: Postulacion[], ajustes: AjustesCola, hoy: Date): Cola {
  const hechas = enviadasHoyPorTipo(postulaciones, hoy);
  const faltan = { empleo: Math.max(0, ajustes.metaDiaria - hechas.empleos), proyecto: Math.max(0, ajustes.metaFreelance - hechas.freelance) };
  const tomadas = { empleo: 0, proyecto: 0 };
  const porFuente = new Map<FuenteId, number>();
  const items: VacantePuntuada[] = [];
  const empresas = new Set<string>();
  /** Una empresa puede firmar distinto cada vacante («Spin - Job Board External»); su tablero es el mismo. */
  const tableros = new Set<string>();
  const candidatas = vacantes
    .filter((v) => abreLaSolicitud(v.vacante) && v.prioridad.recomendacion !== "descartar" && (v.prioridad.valor ?? 0) >= AFINIDAD_MINIMA)
    .sort((a, b) => (b.prioridad.valor ?? 0) - (a.prioridad.valor ?? 0));
  const tomar = (v: VacantePuntuada) => {
    const tipo = v.vacante.tipo === "proyecto" ? "proyecto" : "empleo";
    if (tomadas[tipo] >= faltan[tipo] || items.includes(v)) return;
    // Una sola vacante por empresa, y ninguna donde ya tienes un proceso abierto.
    const empresa = tipo === "empleo" ? mismaEmpresa(v.vacante.empresa) : "";
    const tablero = tableroDe(v.vacante);
    if (empresa && (empresas.has(empresa) || (tablero && tableros.has(tablero)) || postulacionEnProceso(postulaciones, empresa))) return;
    const n = porFuente.get(v.vacante.fuente) ?? 0;
    if (n >= ajustes.topePorFuente) return;
    porFuente.set(v.vacante.fuente, n + 1);
    tomadas[tipo]++;
    if (empresa) empresas.add(empresa);
    if (tablero) tableros.add(tablero);
    items.push(v);
  };
  candidatas.filter((v) => v.vacante.tipo !== "proyecto" && laLlenaLaExtension(v.vacante)).forEach(tomar);
  candidatas.forEach(tomar);
  // Primero los empleos que llena la extensión, luego los que se llenan a mano; las propuestas freelance son el extra.
  const grupo = (v: Vacante) => (v.tipo === "proyecto" ? 2 : laLlenaLaExtension(v) ? 0 : 1);
  items.sort((a, b) => grupo(a.vacante) - grupo(b.vacante) || (b.prioridad.valor ?? -1) - (a.prioridad.valor ?? -1));
  return {
    items,
    enviadasHoy: hechas.empleos + hechas.freelance,
    faltanHoy: faltan.empleo + faltan.proyecto,
    empleos: { enviadas: hechas.empleos, meta: ajustes.metaDiaria },
    freelance: { enviadas: hechas.freelance, meta: ajustes.metaFreelance },
  };
}

/** El motivo principal de encaje, en una línea, para decidir rápido. */
export function motivoPrincipal(v: VacantePuntuada): string {
  const r = v.resumen;
  if (r.total > 0) return `Cubres ${r.cubiertas} de ${r.total} requisitos${r.brechas.length ? `; te falta ${r.brechas.slice(0, 2).join(" y ")}` : ""}.`;
  return v.prioridad.factores[0] ?? "Sin análisis suficiente.";
}
