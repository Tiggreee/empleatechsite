import type { PoolClient } from "pg";
import { APP_PROFILE_NAME } from "@/config/app";
import { sanitizarResumen } from "@/core/analisis/resumen";
import { respuestasConElCv } from "@/core/perfil/delCv";
import type { PerfilJson } from "@/core/perfil/estructurado";
import { cvActivo, estructuradoDe } from "@/core/perfil/perfil";
import type { Respuestas } from "@/core/perfil/respuestas";
import {
  buscarVacantes,
  huellaPuntaje,
  ordenar,
  palabrasDeLaBusqueda,
  pasaFiltros,
  puntuar,
  respuestasParaPuntuar,
  terminosDelCv,
  vueltaDe,
  type ResultadoFuente,
  type VacantePuntuada,
} from "@/core/vacantes/busqueda";
import { oportunidades, type Oportunidad } from "@/core/vacantes/oportunidades";
import { consultaDe, palabrasConElCv, preferenciasIniciales, sanitizarPreferencias, sumarNovedades, type PreferenciasBusqueda } from "@/core/vacantes/preferencias";
import { DIAS_SIN_VERLA, DIAS_VIGENCIA, FUENTES, FUENTES_DE_EMPRESAS, completarVacante, type FuenteId, type Vacante } from "@/core/vacantes/vacante";
import type { Prioridad } from "@/core/seguimiento/prioridad";
import { ajustePorAprendizaje, huellaAprendizaje } from "@/core/aprendizaje/aprendizaje";
import { calcularAprendizaje } from "./aprendizaje";
import { loadState } from "./app-state";
import { comoUsuario, consulta } from "./db";
import { ADAPTADORES, EMPRESAS_INICIALES, NOVEDADES, contextoReal } from "./fuentes";
import { contextoFalso } from "./fuentes/falsas";

export const ESTADOS_VACANTE = ["nueva", "guardada", "descartada"] as const;
export type EstadoVacante = (typeof ESTADOS_VACANTE)[number];

export interface VacanteGuardada extends VacantePuntuada {
  estado: EstadoVacante;
  encontradaEn: string;
}

export class ErrorVacantes extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

/**
 * Con qué se ordenan y filtran tus vacantes: tus respuestas con lo que tu CV ya dice (años, inglés) y, si no declaraste
 * países, el de tu CV.
 */
function respuestasParaOrdenar(respuestas: Respuestas, cv: PerfilJson | undefined, ahora: Date): Respuestas {
  return respuestasParaPuntuar(respuestasConElCv(respuestas, cv, ahora), cv?.basics.location?.countryCode);
}

async function asegurarPerfil(client: PoolClient, usuario: string): Promise<void> {
  await client.query(`insert into profiles (id, display_name) values ($1, $2) on conflict (id) do nothing`, [usuario, APP_PROFILE_NAME]);
}

// ---------------------------------------------------------------------------------------------------------------
// Preferencias

export async function leerPreferencias(usuario: string): Promise<PreferenciasBusqueda> {
  const [{ perfil }, fila] = await Promise.all([loadState(usuario), consulta(usuario, `select busqueda_json from profiles where id = $1`, [usuario])]);
  const activo = cvActivo(perfil);
  const cv = activo ? estructuradoDe(activo) : undefined;
  const base = preferenciasIniciales(cv, respuestasConElCv(perfil.respuestas, cv, new Date()), EMPRESAS_INICIALES);
  const guardadas = fila.rows[0]?.busqueda_json;
  return guardadas && Object.keys(guardadas).length ? sanitizarPreferencias(sumarNovedades(guardadas, NOVEDADES), base) : base;
}

export async function guardarPreferencias(usuario: string, crudo: unknown): Promise<PreferenciasBusqueda> {
  const p = sanitizarPreferencias(crudo, await leerPreferencias(usuario));
  await comoUsuario(usuario, async (client) => {
    await asegurarPerfil(client, usuario);
    await client.query(`update profiles set busqueda_json = $2::jsonb, updated_at = now() where id = $1`, [usuario, JSON.stringify(p)]);
  });
  return p;
}

// ---------------------------------------------------------------------------------------------------------------
// Vacantes

function prioridadSegura(x: unknown): Prioridad {
  const o = (typeof x === "object" && x !== null ? x : {}) as Record<string, unknown>;
  return {
    valor: typeof o.valor === "number" ? o.valor : null,
    recomendacion: (["postular", "revisar", "descartar", "sin-analisis"] as const).includes(o.recomendacion as never) ? (o.recomendacion as Prioridad["recomendacion"]) : "sin-analisis",
    factores: Array.isArray(o.factores) ? o.factores.filter((f): f is string => typeof f === "string").slice(0, 12) : [],
  };
}

/** Vuelve a puntuar las vacantes por revisar que se calcularon con otro CV u otras respuestas. */
export async function repuntuarSiCambio(usuario: string, ahora = new Date()): Promise<number> {
  const { perfil } = await loadState(usuario);
  const cv = cvActivo(perfil);
  if (!cv) return 0;
  const aprendizaje = await calcularAprendizaje(usuario, ahora);
  const respuestas = respuestasParaOrdenar(perfil.respuestas, estructuradoDe(cv), ahora);
  const huella = huellaPuntaje(cv, respuestas, huellaAprendizaje(aprendizaje));
  const { rows } = await consulta(
    usuario,
    `select id, datos_json from vacantes where profile_id = $1 and estado = 'nueva' and huella is distinct from $2 limit 500`,
    [usuario, huella],
  );
  if (!rows.length) return 0;
  await comoUsuario(usuario, async (client) => {
    for (const r of rows) {
      // Las guardadas antes de que se dedujeran modalidad y países del título y la ubicación se corrigen aquí.
      const v = completarVacante(r.datos_json as Vacante);
      const p = puntuar(v, cv.texto, respuestas, ahora, ajustePorAprendizaje(aprendizaje, v));
      await client.query(
        `update vacantes set datos_json = $3::jsonb, resumen_json = $4::jsonb, prioridad_json = $5::jsonb, score = $6, huella = $7
          where profile_id = $1 and id = $2`,
        [usuario, r.id, JSON.stringify(v), JSON.stringify(p.resumen), JSON.stringify(p.prioridad), p.prioridad.valor, huella],
      );
    }
  });
  return rows.length;
}

type FiltroLista = { paises: string[]; ocultarEntrada: boolean };

/**
 * Con qué se filtra «Por revisar»: los países donde puedes trabajar (los que declaraste o, si no, el de tu CV, como al
 * puntuar) y si ocultas becas y puestos junior.
 */
async function filtroDeLista(usuario: string): Promise<FiltroLista> {
  const [{ perfil }, prefs] = await Promise.all([loadState(usuario), leerPreferencias(usuario)]);
  const cv = cvActivo(perfil);
  const paises = respuestasParaOrdenar(perfil.respuestas, cv ? estructuradoDe(cv) : undefined, new Date()).paisesAutorizado;
  return { paises, ocultarEntrada: prefs.ocultarEntrada };
}

/** Las que no puedes o no quieres tomar (otro país, beca o junior si lo ocultas) no salen ni cuentan en «Por revisar». */
const seMuestra = (v: { paises?: unknown; titulo?: unknown }, f: FiltroLista) =>
  pasaFiltros(
    { paises: Array.isArray(v.paises) ? v.paises : [], titulo: typeof v.titulo === "string" ? v.titulo : undefined },
    { soloRemoto: false, paises: f.paises, ocultarEntrada: f.ocultarEntrada },
  ).ok;

/**
 * Una vacante por revisar caduca a los DIAS_VIGENCIA de publicada (o de encontrada, si la fuente no da fecha). El
 * tablero de una empresa solo publica lo que sigue abierto: ahí cuenta cuándo la vimos por última vez, no su antigüedad.
 * Se sigue guardando, para que un descarte no reaparezca; lo que ya guardaste o descartaste no caduca. En SQL, para que
 * las viejas no ocupen el límite de la lista. Las que llegaron de una plataforma que ya no usamos tampoco salen.
 */
const VIGENTE = `(estado <> 'nueva' or fuente in (${FUENTES.map((f) => `'${f}'`).join(", ")}) and case when fuente in (${FUENTES_DE_EMPRESAS.map((f) => `'${f}'`).join(", ")})
  then actualizada_en > now() - make_interval(days => ${DIAS_SIN_VERLA})
  else coalesce((datos_json->>'publicadaEn')::timestamptz, encontrada_en) > now() - make_interval(days => ${DIAS_VIGENCIA}) end)`;

/** Los proyectos freelance llegan por decenas: con su propio límite no le quitan lugar a los empleos. */
const MAX_PROYECTOS = 60;

export async function listarVacantes(usuario: string, estado: EstadoVacante = "nueva", limite = 200): Promise<VacanteGuardada[]> {
  if (estado === "nueva") await repuntuarSiCambio(usuario);
  const filtro: FiltroLista = estado === "nueva" ? await filtroDeLista(usuario) : { paises: [], ocultarEntrada: false };
  const { rows } = await consulta(
    usuario,
    `select datos_json, resumen_json, prioridad_json, estado, encontrada_en
       from (select *, datos_json->>'tipo' is not distinct from 'proyecto' as proyecto,
                    row_number() over (partition by datos_json->>'tipo' is not distinct from 'proyecto' order by score desc nulls last, encontrada_en desc) as lugar
               from vacantes
              where profile_id = $1 and estado = $2 and ${VIGENTE}) v
      where lugar <= case when proyecto then $4::int else $3::int end
      order by score desc nulls last, encontrada_en desc`,
    [usuario, estado, Math.max(1, Math.min(500, limite)), estado === "nueva" ? MAX_PROYECTOS : 200],
  );
  return rows.flatMap((r) => {
    const resumen = sanitizarResumen(r.resumen_json);
    const vacante = r.datos_json as Vacante;
    if (!resumen || !seMuestra(vacante, filtro)) return [];
    return [{ vacante, resumen, prioridad: prioridadSegura(r.prioridad_json), estado: r.estado as EstadoVacante, encontradaEn: new Date(r.encontrada_en).toISOString() }];
  });
}

export interface OportunidadesDeMejora {
  oportunidades: Oportunidad[];
  /** Empleos (no proyectos freelance) sobre los que se calculó. */
  empleos: number;
  /** Cuántos ya están en 90 o más, y el mejor puntaje. */
  sobre90: number;
  mejor: number | null;
}

/** Qué te subiría más el puntaje, sobre las vacantes por revisar y las guardadas (ver core/vacantes/oportunidades). */
export async function oportunidadesDeMejora(usuario: string, ahora = new Date()): Promise<OportunidadesDeMejora> {
  const { perfil } = await loadState(usuario);
  const cv = cvActivo(perfil);
  if (!cv) return { oportunidades: [], empleos: 0, sobre90: 0, mejor: null };
  const items = [...(await listarVacantes(usuario, "nueva", 300)), ...(await listarVacantes(usuario, "guardada", 200))];
  const empleos = items.filter((i) => i.vacante.tipo !== "proyecto" && i.prioridad.valor !== null);
  const valores = empleos.map((i) => i.prioridad.valor as number);
  return {
    oportunidades: oportunidades(items, cv.texto, respuestasParaOrdenar(perfil.respuestas, estructuradoDe(cv), ahora), ahora),
    empleos: empleos.length,
    sobre90: valores.filter((v) => v >= 90).length,
    mejor: valores.length ? Math.max(...valores) : null,
  };
}

export async function obtenerVacante(usuario: string, id: string): Promise<VacanteGuardada> {
  const { rows } = await consulta(
    usuario,
    `select datos_json, resumen_json, prioridad_json, estado, encontrada_en from vacantes where profile_id = $1 and id = $2`,
    [usuario, id.slice(0, 300)],
  );
  const r = rows[0];
  const resumen = r && sanitizarResumen(r.resumen_json);
  if (!r || !resumen) throw new ErrorVacantes(404, "Vacante no encontrada.");
  return { vacante: r.datos_json as Vacante, resumen, prioridad: prioridadSegura(r.prioridad_json), estado: r.estado as EstadoVacante, encontradaEn: new Date(r.encontrada_en).toISOString() };
}

export async function contarVacantes(usuario: string): Promise<Record<EstadoVacante, number>> {
  const [{ rows }, filtro] = await Promise.all([
    consulta(usuario, `select estado, datos_json->'paises' as paises, datos_json->>'titulo' as titulo from vacantes where profile_id = $1 and ${VIGENTE}`, [usuario]),
    filtroDeLista(usuario),
  ]);
  const out: Record<EstadoVacante, number> = { nueva: 0, guardada: 0, descartada: 0 };
  for (const r of rows) {
    if (!ESTADOS_VACANTE.includes(r.estado) || (r.estado === "nueva" && !seMuestra(r, filtro))) continue;
    out[r.estado as EstadoVacante] += 1;
  }
  return out;
}

export async function cambiarEstadoVacante(usuario: string, id: string, estado: EstadoVacante): Promise<void> {
  if (!ESTADOS_VACANTE.includes(estado)) throw new ErrorVacantes(400, "Estado inválido.");
  const r = await consulta(usuario, `update vacantes set estado = $3, actualizada_en = now() where profile_id = $1 and id = $2`, [usuario, id.slice(0, 300), estado]);
  if (!r.rowCount) throw new ErrorVacantes(404, "Vacante no encontrada.");
}

export interface EstadoFuente {
  fuente: FuenteId;
  ultimaEn: string;
  estado: string;
  detalle?: string;
}

export async function consultasPorFuente(usuario: string): Promise<EstadoFuente[]> {
  const { rows } = await consulta(usuario, `select fuente, ultima_en, estado, detalle from consultas_fuente where profile_id = $1`, [usuario]);
  return rows
    .filter((r) => (FUENTES as readonly string[]).includes(r.fuente))
    .map((r) => ({ fuente: r.fuente as FuenteId, ultimaEn: new Date(r.ultima_en).toISOString(), estado: r.estado, ...(r.detalle ? { detalle: r.detalle } : {}) }));
}

async function guardarResultados(usuario: string, puntuadas: VacantePuntuada[], reporte: ResultadoFuente[], enTableros: Vacante[], ahora: Date, huella: string): Promise<number> {
  return comoUsuario(usuario, async (client) => {
    await asegurarPerfil(client, usuario);
    let nuevas = 0;
    // El tablero de una empresa llega completo: lo que sigue ahí está abierto y lo que falta ya cerró.
    if (enTableros.length) {
      const tableros = [...new Set(enTableros.map((v) => `${v.fuente}:${v.idExterno.split("/")[0]}`))];
      await client.query(
        `update vacantes set actualizada_en = case when id = any($2::text[]) then $4::timestamptz else 'epoch'::timestamptz end
          where profile_id = $1 and estado = 'nueva' and split_part(id, '/', 1) = any($3::text[])`,
        [usuario, enTableros.map((v) => v.id), tableros, ahora.toISOString()],
      );
    }
    for (const p of puntuadas) {
      // Una vacante descartada o ya guardada conserva su estado aunque vuelva a aparecer.
      const r = await client.query(
        `insert into vacantes (profile_id, id, fuente, datos_json, resumen_json, prioridad_json, score, huella, encontrada_en, actualizada_en)
         values ($1, $2, $3, $4::jsonb, $5::jsonb, $6::jsonb, $7, $9, $8, $8)
         on conflict (profile_id, id) do update
           set datos_json = excluded.datos_json, resumen_json = excluded.resumen_json, prioridad_json = excluded.prioridad_json,
               score = excluded.score, huella = excluded.huella, actualizada_en = excluded.actualizada_en
         returning (xmax = 0) as insertada`,
        [usuario, p.vacante.id, p.vacante.fuente, JSON.stringify(p.vacante), JSON.stringify(p.resumen), JSON.stringify(p.prioridad), p.prioridad.valor, ahora.toISOString(), huella],
      );
      if (r.rows[0]?.insertada) nuevas++;
    }
    for (const r of reporte) {
      if (r.estado === "omitida") continue;
      await client.query(
        `insert into consultas_fuente (profile_id, fuente, ultima_en, estado, detalle) values ($1, $2, $3, $4, $5)
         on conflict (profile_id, fuente) do update set ultima_en = excluded.ultima_en, estado = excluded.estado, detalle = excluded.detalle`,
        [usuario, r.fuente, ahora.toISOString(), r.estado, r.detalle ?? null],
      );
    }
    return nuevas;
  });
}

export interface ResultadoBusqueda {
  reporte: ResultadoFuente[];
  encontradas: number;
  nuevas: number;
}

/** Busca en las plataformas elegidas, puntúa contra el CV activo y guarda. */
export async function buscarAhora(usuario: string, ahora = new Date()): Promise<ResultadoBusqueda> {
  const { perfil } = await loadState(usuario);
  const cv = cvActivo(perfil);
  if (!cv) throw new ErrorVacantes(409, "Primero sube tu CV: lo usamos para buscar y ordenar las vacantes.");
  const prefs = await leerPreferencias(usuario);
  if (!prefs.fuentes.length) throw new ErrorVacantes(400, "Elige al menos una plataforma.");
  if (!prefs.palabras.length) throw new ErrorVacantes(400, "Escribe al menos un puesto o palabra clave a buscar.");

  // Solo cuentan las consultas exitosas para el intervalo: si una fuente falló, se puede reintentar.
  const ultimas = Object.fromEntries((await consultasPorFuente(usuario)).filter((c) => c.estado === "ok").map((c) => [c.fuente, new Date(c.ultimaEn)]));
  const ctx = process.env.EMPLEATECH_FUENTES_FALSAS === "1" ? contextoFalso(ahora) : contextoReal(ahora);
  // Sin países declarados se busca con el de tu CV: traer vacantes que piden vivir en otro país solo llena la lista.
  const paraPuntuar = respuestasParaOrdenar(perfil.respuestas, estructuradoDe(cv), ahora);
  // Se busca alrededor de tus herramientas, no solo de los títulos que escribiste; cada hora y cada día rota cuáles van primero.
  const palabras = palabrasDeLaBusqueda(palabrasConElCv(prefs.palabras, estructuradoDe(cv)), terminosDelCv(cv.texto), vueltaDe(ahora));
  const aprendizaje = await calcularAprendizaje(usuario, ahora);
  const puntuada = (v: Vacante) => puntuar(v, cv.texto, paraPuntuar, ahora, ajustePorAprendizaje(aprendizaje, v));
  const { vacantes, reporte, enTableros } = await buscarVacantes(
    prefs.fuentes.map((f) => ADAPTADORES[f]),
    { ...consultaDe(prefs, paraPuntuar), palabras },
    ctx,
    { ultimaConsulta: ultimas, afinidad: (v) => puntuada(v).prioridad.valor ?? 0 },
  );
  const puntuadas = ordenar(vacantes.map(puntuada));
  const nuevas = await guardarResultados(usuario, puntuadas, reporte, enTableros, ahora, huellaPuntaje(cv, paraPuntuar, huellaAprendizaje(aprendizaje)));
  return { reporte, encontradas: puntuadas.length, nuevas };
}
