import { perfilATexto, prepararDocumentos, type IdiomaDoc } from "@/core/documentos/aMedida";
import { cvATexto } from "@/core/documentos/formato";
import { detectarIdioma, prep } from "@/core/analisis/texto";
import type { DatosAutollenado } from "@/core/autollenado/campos";
import { armarCola, postulacionEnProceso } from "@/core/vacantes/cola";
import { esFuenteFreelance } from "@/core/vacantes/fuentes";
import { puestoYEmpresa } from "@/core/autollenado/envio";
import { estudioMasAlto } from "@/core/autollenado/estudios";
import { claveDePostulacion, clavesDeVacante } from "@/core/autollenado/url";
import { respuestasConElCv } from "@/core/perfil/delCv";
import type { PerfilJson } from "@/core/perfil/estructurado";
import { cvActivo, estructuradoDe } from "@/core/perfil/perfil";
import { SELLO_ITEMS, analizarOferta, crear, marcarPostulada } from "@/core/seguimiento/seguimiento";
import type { Vacante } from "@/core/vacantes/vacante";
import { aplicarCambios, loadState } from "./app-state";
import { consulta } from "./db";
import { cartaAPdf, cvAPdf } from "./pdf";
import { ErrorVacantes, leerPreferencias, listarVacantes } from "./vacantes";

export interface ArchivoBase64 {
  nombre: string;
  tipo: "application/pdf";
  base64: string;
}

export interface RespuestaAutollenado {
  datos: DatosAutollenado;
  /** `descripcion`: para que tu IA local conteste «¿por qué aquí?» con lo que dice la vacante, sin inventar. */
  vacante?: { id: string; titulo: string; empresa: string; descripcion: string };
  archivos: { cv?: ArchivoBase64; carta?: ArchivoBase64 };
  /** Puesto al que ya te postulaste en esta empresa y sigue en proceso. */
  enProceso?: string;
}

const MAX_APRENDIDAS = 500;

/** Nombre de archivo sin caracteres raros: algunos ATS rechazan acentos o signos. */
function nombreArchivo(...partes: string[]): string {
  const base = partes
    .filter(Boolean)
    .join(" - ")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^A-Za-z0-9 .-]+/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 90);
  return `${base || "documento"}.pdf`;
}

async function vacantePorUrl(usuario: string, url: string): Promise<Vacante | undefined> {
  const clave = claveDePostulacion(url);
  if (!clave) return undefined;
  const { rows } = await consulta(usuario, `select datos_json from vacantes where profile_id = $1 order by actualizada_en desc limit 2000`, [usuario]);
  return rows.map((r) => r.datos_json as Vacante).find((v) => clavesDeVacante(v).has(clave));
}

async function leerAprendidas(usuario: string): Promise<Record<string, string>> {
  const { rows } = await consulta(usuario, `select aprendidas_json from profiles where id = $1`, [usuario]);
  const crudo = rows[0]?.aprendidas_json;
  if (!crudo || typeof crudo !== "object") return {};
  return Object.fromEntries(Object.entries(crudo as Record<string, unknown>).filter((e): e is [string, string] => typeof e[1] === "string"));
}

function partirNombre(completo: string): { nombre: string; apellido: string } {
  const p = completo.trim().split(/\s+/).filter(Boolean);
  if (p.length <= 1) return { nombre: p[0] ?? "", apellido: "" };
  // Con cuatro palabras o más suele haber dos nombres («María José López Pérez»).
  const n = p.length >= 4 ? 2 : 1;
  return { nombre: p.slice(0, n).join(" "), apellido: p.slice(n).join(" ") };
}

function datosDelPerfil(p: PerfilJson, extra: Pick<DatosAutollenado, "vacante" | "respuestas" | "carta" | "cvTexto" | "aprendidas">, ahora: Date): DatosAutollenado {
  const b = p.basics;
  const red = (n: string) => b.profiles.find((x) => x.network.toLowerCase() === n)?.url;
  const actual = p.work.find((w) => !w.endDate);
  const ultimo = actual ?? p.work[0];
  return {
    ...partirNombre(b.name),
    nombreCompleto: b.name,
    correo: b.email,
    telefono: b.phone,
    ciudad: b.location?.city,
    paisResidencia: b.location?.countryCode,
    linkedin: red("linkedin"),
    github: red("github"),
    twitter: red("twitter") ?? red("x"),
    portafolio: b.url,
    empresaActual: actual?.name,
    puestoActual: actual?.position,
    estudios: estudioMasAlto(p.education, ahora),
    ...(ultimo ? { empleo: { empresa: ultimo.name, puesto: ultimo.position, inicio: ultimo.startDate, fin: ultimo.endDate } } : {}),
    ...extra,
  };
}

/** Todo lo que la extensión necesita para llenar el formulario que está abierto. */
export async function datosParaFormulario(usuario: string, url: string, ahora = new Date()): Promise<RespuestaAutollenado> {
  const { perfil, postulaciones } = await loadState(usuario);
  const cv = cvActivo(perfil);
  if (!cv) throw new ErrorVacantes(409, "Primero sube tu CV en EmpleaTech.");
  const base = estructuradoDe(cv);
  const [vacante, aprendidas] = await Promise.all([vacantePorUrl(usuario, url), leerAprendidas(usuario)]);

  let doc: PerfilJson = base;
  let idioma: IdiomaDoc = detectarIdioma(prep(perfilATexto(base)).folded) === "en" ? "en" : "es";
  let carta: string | undefined;
  if (vacante) {
    const d = prepararDocumentos(base, { titulo: vacante.titulo, empresa: vacante.empresa, texto: vacante.descripcion }, perfil.respuestas, ahora);
    doc = d.cv;
    idioma = d.idioma;
    carta = d.carta;
  }

  const nombre = base.basics.name;
  const abierta = vacante && postulacionEnProceso(postulaciones, vacante.empresa);
  const [pdfCv, pdfCarta] = await Promise.all([cvAPdf(doc, idioma), carta ? cartaAPdf(carta, nombre) : Promise.resolve(undefined)]);
  return {
    // El formulario sí toma de tu CV lo que no contestaste (años, inglés, país); la carta de arriba, solo lo declarado.
    datos: datosDelPerfil(base, { respuestas: respuestasConElCv(perfil.respuestas, base, ahora), carta, cvTexto: cvATexto(doc, idioma), aprendidas, ...(vacante ? { vacante: { empresa: vacante.empresa, paises: vacante.paises } } : {}) }, ahora),
    ...(vacante ? { vacante: { id: vacante.id, titulo: vacante.titulo, empresa: vacante.empresa, descripcion: (vacante.descripcion ?? "").slice(0, 3000) } } : {}),
    ...(abierta ? { enProceso: abierta.puesto } : {}),
    archivos: {
      cv: { nombre: nombreArchivo("CV", nombre), tipo: "application/pdf", base64: Buffer.from(pdfCv).toString("base64") },
      ...(pdfCarta ? { carta: { nombre: nombreArchivo("Carta", nombre, vacante?.empresa ?? ""), tipo: "application/pdf" as const, base64: Buffer.from(pdfCarta).toString("base64") } } : {}),
    },
  };
}

/**
 * Tú enviaste el formulario (la extensión vio la confirmación): queda en el tracker como postulada. Ese clic en
 * «Enviar» es el sello humano. Si ya estaba registrada, no se duplica.
 */
export async function registrarEnvio(usuario: string, url: string, tituloPagina: string, ahora = new Date()): Promise<{ registrada: boolean; empresa: string; puesto: string }> {
  const [{ perfil, postulaciones }, vacante] = await Promise.all([loadState(usuario), vacantePorUrl(usuario, url)]);
  const clave = claveDePostulacion(url);
  // Fuera de tu búsqueda, el puesto y la empresa salen del título del formulario y de su dirección.
  const deducido = vacante ? undefined : puestoYEmpresa(url, tituloPagina);
  const empresa = vacante?.empresa ?? deducido?.empresa ?? "Empresa";
  const puesto = vacante?.titulo ?? deducido?.puesto ?? "Postulación";
  const destino = vacante?.urlPostular ?? vacante?.url ?? url;
  const claveDestino = claveDePostulacion(destino);
  const yaEsta = postulaciones.some((p) => {
    if (!p.postuladaEn) return false;
    const c = claveDePostulacion(p.url);
    return c === clave || c === claveDestino;
  });
  if (yaEsta) return { registrada: false, empresa, puesto };

  const cv = cvActivo(perfil);
  const id = crypto.randomUUID();
  const oferta = vacante && cv ? analizarOferta(cv.texto, `${vacante.titulo}\n${vacante.descripcion}`, cv.id, ahora) : undefined;
  const nueva = marcarPostulada(crear([], { empresa, puesto, url: destino, oferta }, ahora, id), id, [...SELLO_ITEMS], ahora);
  // Solo esta postulación: lo que tengas abierto en otra pestaña no se toca.
  await aplicarCambios(usuario, { postulaciones: { guardar: nueva, borrar: [] } });
  if (vacante) await consulta(usuario, `update vacantes set estado = 'guardada', actualizada_en = now() where profile_id = $1 and id = $2`, [usuario, vacante.id]);
  return { registrada: true, empresa, puesto };
}

/** La vacante ya no existe: sale de tu lista. */
export async function descartarCerrada(usuario: string, url: string): Promise<{ descartada: boolean }> {
  const vacante = await vacantePorUrl(usuario, url);
  if (vacante) await consulta(usuario, `update vacantes set estado = 'descartada', actualizada_en = now() where profile_id = $1 and id = $2`, [usuario, vacante.id]);
  return { descartada: Boolean(vacante) };
}

export interface PropuestaParaProyecto {
  titulo: string;
  propuesta: string;
  idioma: IdiomaDoc;
  enfasis: string[];
  brechas: string[];
}

/**
 * Propuesta para un proyecto freelance que tienes abierto. Si el proyecto llegó por tu búsqueda se usa su descripción
 * completa; si no (Workana, Upwork), lo que la extensión leyó de la página.
 */
export async function propuestaParaProyecto(usuario: string, url: string, tituloPagina: string, textoPagina: string, ahora = new Date()): Promise<PropuestaParaProyecto> {
  const [{ perfil }, vacante] = await Promise.all([loadState(usuario), vacantePorUrl(usuario, url)]);
  const cv = cvActivo(perfil);
  if (!cv) throw new ErrorVacantes(409, "Primero sube tu CV en EmpleaTech.");
  const titulo = (vacante?.titulo ?? tituloPagina).trim().slice(0, 300);
  const texto = (vacante?.descripcion ?? textoPagina).trim();
  if (texto.length < 40) throw new ErrorVacantes(400, "No encontré la descripción del proyecto en esta página. Abre la página del proyecto y vuelve a intentar.");
  const d = prepararDocumentos(estructuradoDe(cv), { titulo: titulo || "tu proyecto", empresa: vacante?.empresa ?? "", texto, tipo: "proyecto" }, perfil.respuestas, ahora);
  return { titulo: titulo || "Proyecto freelance", propuesta: d.propuesta, idioma: d.idioma, enfasis: d.enfasis.slice(0, 8), brechas: d.brechas.slice(0, 8) };
}

/** Guarda lo que respondiste a mano para reutilizarlo en el siguiente formulario. */
export async function guardarAprendidas(usuario: string, items: unknown): Promise<number> {
  if (!Array.isArray(items)) return 0;
  const nuevas: Record<string, string> = {};
  for (const it of items.slice(0, 100)) {
    const o = (typeof it === "object" && it !== null ? it : {}) as Record<string, unknown>;
    if (typeof o.clave !== "string" || typeof o.valor !== "string") continue;
    const clave = o.clave.trim().slice(0, 160);
    const valor = o.valor.trim().slice(0, 2000);
    if (clave.length >= 4 && valor) nuevas[clave] = valor;
  }
  if (!Object.keys(nuevas).length) return 0;
  const todas = { ...(await leerAprendidas(usuario)), ...nuevas };
  const recortadas = Object.fromEntries(Object.entries(todas).slice(-MAX_APRENDIDAS));
  await consulta(usuario, `update profiles set aprendidas_json = $2::jsonb, updated_at = now() where id = $1`, [usuario, JSON.stringify(recortadas)]);
  return Object.keys(nuevas).length;
}

/**
 * Para el arranque diario de la extensión: las ligas de tu lista de hoy, en el mismo orden que ves en «Hoy». La
 * extensión se queda solo con los formularios que sabe enviar y respeta su propio tope diario.
 */
export async function ligasDeHoy(usuario: string, ahora = new Date()): Promise<string[]> {
  const [{ postulaciones }, vacantes, prefs] = await Promise.all([loadState(usuario), listarVacantes(usuario, "nueva"), leerPreferencias(usuario)]);
  const conFreelance = prefs.fuentes.some(esFuenteFreelance);
  const cola = armarCola(vacantes, postulaciones, { metaDiaria: prefs.metaDiaria, metaFreelance: conFreelance ? prefs.metaFreelance : 0, topePorFuente: prefs.topePorFuente }, ahora);
  return cola.items.map((i) => i.vacante.urlPostular ?? i.vacante.url);
}
