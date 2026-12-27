/**
 * Preguntas abiertas («¿Por qué quieres trabajar aquí?») contestadas por una IA que corre en tu computadora.
 * Aquí vive lo que no depende del navegador: qué preguntas se contestan, qué se le pide a la IA y qué respuesta se
 * acepta. La IA no inventa: si tu CV no alcanza para contestar con honestidad, la pregunta queda para ti.
 */
import { normalizarEtiqueta, type DatosAutollenado, type IdiomaForm } from "./campos";
import type { Control } from "./dom";

/** Atributo de los campos que escribió la IA: se ven en amarillo y piden tu revisión las primeras veces. */
export const MARCA_IA = "data-empleatech-ia";
/** Las primeras postulaciones con respuestas de la IA las apruebas tú antes de enviar. */
export const SUPERVISADAS_IA = 5;
/** Lo que la IA contesta cuando tu CV no le alcanza. */
export const SIN_DATOS = "SIN_DATOS";
const MAX_CV = 6000;
const MAX_VACANTE = 3000;

/** Datos que no se le piden a la IA: o son tuyos y no se adivinan, o no son una pregunta de redacción. */
const NO_SE_REDACTA =
  /\b(robots?|captcha|console|certify|certifico|country|pais|pronouns?|pronombres?|address|direccion|zip|postal|birth|nacimiento|curp|rfc|ssn|social security|passport|pasaporte|password|contrasena|salary|salario|sueldo|phone|telefono|e ?mail|correo|name|nombre|refer\w*|referid\w*|how did you (hear|find)|como te enteraste|donde (viste|encontraste)|url|link to your|website|sitio web|linkedin|github|portfolio|portafolio)\b/;
/** Una pregunta de redacción: termina en «?», pide contar algo o es larga. */
const ES_PREGUNTA = /\?|^(tell|describe|explain|share|why|what|how|walk us|give us|cuentanos|cuentame|describe|explica|comparte|por que|que |como )/;

/** Preguntas obligatorias de texto libre que tu perfil no contesta y que nadie ha llenado. */
export function preguntasAbiertas(controles: Control[], d: DatosAutollenado): Control[] {
  return controles.filter((c) => {
    if ((c.tipo !== "area" && c.tipo !== "texto") || !c.requerido || c.campo) return false;
    if (((c.el as HTMLInputElement).value ?? "").trim()) return false;
    const e = normalizarEtiqueta(c.etiqueta);
    if (e.length < 12 || d.aprendidas[e] !== undefined) return false;
    return !NO_SE_REDACTA.test(e) && (ES_PREGUNTA.test(c.etiqueta.trim().toLowerCase()) || ES_PREGUNTA.test(e) || e.length >= 60);
  });
}

export interface PedidoIa {
  sistema: string;
  usuario: string;
}

export interface VacanteIa {
  titulo: string;
  empresa: string;
  descripcion?: string;
}

/** Lo que se le manda a la IA: tu CV, la vacante y la pregunta, con la orden de no inventar. */
export function pedidoPara(pregunta: string, d: DatosAutollenado, vacante: VacanteIa | undefined, idioma: IdiomaForm): PedidoIa {
  const lengua = idioma === "es" ? "Spanish" : "English";
  const sistema = [
    "You answer job application questions for the candidate, in first person.",
    "Use ONLY facts written in the CANDIDATE CV. Never invent employers, numbers, dates, links, tools or achievements that are not in the CV.",
    "Use job titles exactly as written in the CV. Do not claim interests, passions or experience that the CV does not state.",
    "Facts about the company may come only from the JOB section.",
    `If the CV does not contain enough to answer honestly, reply exactly ${SIN_DATOS}.`,
    `Write in ${lengua}, 2 to 4 sentences, plain text, no greetings, no placeholders, no markdown.`,
  ].join(" ");
  const trabajo = vacante ? `JOB: ${vacante.titulo} at ${vacante.empresa}\n${(vacante.descripcion ?? "").slice(0, MAX_VACANTE)}` : "JOB: (unknown)";
  const usuario = `${trabajo}\n\nCANDIDATE CV:\n${(d.cvTexto ?? "").slice(0, MAX_CV)}\n\nQUESTION: ${pregunta}`;
  return { sistema, usuario };
}

/** Señales de una respuesta que no sirve: plantillas, disculpas de IA o «no tengo experiencia». */
const MALA =
  /\[[^\]]*\]|\{[^}]*\}|<[^>]+>|lorem ipsum|as an ai|language model|como (una )?ia|modelo de lenguaje|i (do not|don.?t) have (enough |any )?(information|experience|details)|i have not (worked|built|had)|no tengo (suficiente |ninguna )?(informacion|información|experiencia)|no he (trabajado|construido)/i;

/**
 * Respuestas que te restan: arrancan negando lo que se pregunta o hablan de «tu CV» en tercera persona. Visto en la
 * evaluación (evaluacion/README.md): a «describe tu experiencia con pruebas automatizadas» llama3.1 abrió con «I have no
 * direct experience…» aunque tu CV tiene JUnit, Vitest y una prueba de carrera. Mejor que esa pregunta quede para ti.
 */
const TE_RESTA = /^i (have no|do not have|don.?t have) (direct |any |prior )?(experience|information)|\b(the|my) (provided )?cv\b/i;

export interface Fuentes {
  /** Tu CV en texto: lo único que vale para hablar de ti. */
  cv: string;
  /** La vacante (puesto, empresa y descripción): solo para hablar de la empresa. */
  vacante: string;
  /** La pregunta del formulario: la respuesta tiene que tratar de lo que pregunta. */
  pregunta?: string;
}

const plano = (s: string) => s.toLowerCase().replace(/[\u2013\u2014]/g, "-").replace(/\s+/g, " ");

/**
 * Lo que la IA no puede sacarse de la manga. Cada número (42%, 2026, 200) tiene que estar en tu CV o en la vacante, y
 * cada puesto que te atribuye («as a Senior Backend Engineer at vmDev») tiene que estar escrito así en tu CV.
 * Visto en la prueba con llama3.1: te subió a «Senior» un puesto que tu CV dice «Software Engineer».
 */
function inventa(t: string, f: Fuentes): boolean {
  const cv = plano(f.cv);
  const todo = `${cv} ${plano(f.vacante)}`.replace(/(\d),(\d)/g, "$1$2");
  for (const n of t.match(/\d[\d,.]*\d|\d/g) ?? []) if (!todo.includes(n.replace(/,/g, ""))) return true;
  for (const m of t.matchAll(/\b(?:[Aa]s|[Cc]omo) (?:an? |un |una )?((?:[A-Z][\w&/+.-]*\s?){1,6}) (?:at|en|in|for|para) [A-Za-z]/g)) {
    if (!cv.includes(plano(m[1].trim()))) return true;
  }
  return false;
}

/** Preguntas sobre inteligencia artificial y respuestas que de verdad hablan de ella. */
const TEMA_IA = /\b(ai|a\.i\.|artificial intelligence|machine learning|llms?|gen ?ai|inteligencia artificial|ia|aprendizaje automático)\b/i;

/**
 * Si te preguntan por IA, la respuesta tiene que hablar de IA. Visto con la IA de Chrome (Gemini Nano): a «cuéntanos
 * algo que hayas hecho con IA» contestó con un proyecto que no usa IA. No es mentira, pero no contesta: mejor tú.
 */
const evadeElTema = (t: string, f: Fuentes) => !!f.pregunta && TEMA_IA.test(f.pregunta) && !TEMA_IA.test(t);

/**
 * La respuesta limpia, o null si no debe escribirse: falta información, es plantilla, no tiene medida razonable,
 * afirma algo que no está en tus fuentes o no contesta lo que se pregunta.
 */
export function respuestaValida(crudo: string, fuentes?: Fuentes): string | null {
  const t = crudo
    .trim()
    .replace(/^(answer|respuesta)\s*:\s*/i, "")
    .replace(/^["'“”]+|["'“”]+$/g, "")
    .trim();
  if (!t || t.includes(SIN_DATOS) || t.length < 40 || t.length > 1500) return null;
  if (MALA.test(t) || TE_RESTA.test(t)) return null;
  return fuentes && (inventa(t, fuentes) || evadeElTema(t, fuentes)) ? null : t;
}

/** Las fuentes contra las que se revisa cada respuesta. */
export const fuentesDe = (d: DatosAutollenado, vacante: VacanteIa | undefined, pregunta?: string): Fuentes => ({
  cv: d.cvTexto ?? "",
  vacante: vacante ? `${vacante.titulo} ${vacante.empresa} ${vacante.descripcion ?? ""}` : "",
  pregunta,
});
