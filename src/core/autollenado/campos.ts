import { detectarIdioma, prep } from "../analisis/texto";
import { ETIQUETAS, PREFIERO_NO_DECIR, fechaDeInicio, type Respuestas } from "../perfil/respuestas";
import { nombraCiudad, paisesDeTexto } from "../vacantes/paises";
import { NOMBRE_NIVEL, cumpleNivel, nivelQuePide, opcionDeNivel, type EstudiosForm } from "./estudios";

/** Qué dato del perfil va en cada campo de un formulario de postulación. */
export type Campo =
  | "nombreCompleto"
  | "nombre"
  | "apellido"
  | "nombrePreferido"
  | "correo"
  | "telefono"
  | "ciudad"
  | "ubicacion"
  | "paisResidencia"
  | "linkedin"
  | "github"
  | "twitter"
  | "portafolio"
  | "empresaActual"
  | "puestoActual"
  | "salario"
  | "moneda"
  | "fechaInicio"
  | "patrocinio"
  | "autorizacion"
  | "aniosExperiencia"
  | "ingles"
  | "reubicacion"
  | "tieneTitulo"
  | "nivelEstudios"
  | "escuela"
  | "carrera"
  | "anioGraduacion"
  | "carta"
  | "cv"
  | "genero"
  | "etnia"
  | "discapacidad"
  | "veterano"
  | "viveEn"
  | "comoSupiste"
  | "relacionPrevia"
  | "empleoEmpresa"
  | "empleoPuesto"
  | "empleoInicioMes"
  | "empleoInicioAnio"
  | "empleoFinMes"
  | "empleoFinAnio";

export type IdiomaForm = "es" | "en";

export interface DatosAutollenado {
  nombre: string;
  apellido: string;
  nombreCompleto: string;
  correo?: string;
  telefono?: string;
  ciudad?: string;
  /** ISO-2 */
  paisResidencia?: string;
  linkedin?: string;
  github?: string;
  twitter?: string;
  portafolio?: string;
  empresaActual?: string;
  puestoActual?: string;
  /** Tu estudio terminado de mayor nivel (un bootcamp no cuenta como título). */
  estudios?: EstudiosForm;
  /** Tu empleo actual o el más reciente, para los formularios que piden el historial. Fechas «AAAA-MM» o «AAAA». */
  empleo?: { empresa?: string; puesto?: string; inicio?: string; fin?: string };
  /** De quién es la vacante y en qué países se ofrece: algunas preguntas hablan de «esta empresa» o «el país del puesto». */
  vacante?: { empresa: string; paises: string[] };
  respuestas: Respuestas;
  carta?: string;
  cvTexto?: string;
  /** Respuestas que diste a mano en formularios anteriores: etiqueta normalizada → valor. */
  aprendidas: Record<string, string>;
}

// ---------------------------------------------------------------------------------------------------------------
// Clasificación

/** Nombre del campo en el HTML → campo, para los sistemas que usan nombres fijos (Greenhouse, Lever, Ashby). */
const POR_NOMBRE: Record<string, Campo> = {
  first_name: "nombre",
  last_name: "apellido",
  preferred_name: "nombrePreferido",
  email: "correo",
  phone: "telefono",
  name: "nombreCompleto",
  _systemfield_name: "nombreCompleto",
  _systemfield_email: "correo",
  _systemfield_phone: "telefono",
  _systemfield_resume: "cv",
  resume: "cv",
  resume_text: "cv",
  cover_letter: "carta",
  cover_letter_text: "carta",
  comments: "carta",
  org: "empresaActual",
  location: "ubicacion",
  "company-name-0": "empleoEmpresa",
  "title-0": "empleoPuesto",
  "start-date-month-0": "empleoInicioMes",
  "start-date-year-0": "empleoInicioAnio",
  "end-date-month-0": "empleoFinMes",
  "end-date-year-0": "empleoFinAnio",
  "school--0": "escuela",
  "degree--0": "nivelEstudios",
  "discipline--0": "carrera",
};

/** Nombran un dato tuyo pero preguntan otra cosa: llenarlas con ese dato sería contestar mal. */
const PREGUNTA_OTRA_COSA =
  /\b(email me|may we contact|podemos contactar)\b|\b(how did you perform|degree result|rationale|calificaciones|promedio)\b.*\b(school|university|degree|escuela|universidad|carrera)\b|\bdegree result\b/;

/** El orden importa: la primera regla que coincide gana («visa sponsorship» antes que «authorized to work»). */
const REGLAS: [Campo, RegExp][] = [
  ["comoSupiste", /\b(how did you (first )?(hear|find out|learn|find) (about|this|us)|where did you (hear|find|see)|como (te enteraste|supiste|nos conociste|conociste)|donde (viste|encontraste|te enteraste))\b/],
  [
    "relacionPrevia",
    /\b(have you (ever |previously )?(worked (for|at)|been employed (by|at))|(previously|ever) (worked|been employed|employed) (for|at|by)|(been )?referred (to )?by|(family|personal|economic|contractual)\b.*\brelationship|has trabajado (antes |previamente |alguna vez )?(en|para)|te (refirio|recomendo)|familiares? (que trabajen? )?en|parentesco)\b/,
  ],
  // Antes que ciudad y ubicación: se contesta con sí o no, no con el lugar.
  ["viveEn", /^(do you (currently )?(live|reside)|are you (currently )?(based|located|living|residing|in an?)|(actualmente )?(vives|resides|te encuentras|estas ubicad[oa]))\b/],
  ["nombrePreferido", /\b(preferred (first )?name|nombre preferido)\b/],
  ["nombre", /\b(first name|given name|primer nombre|nombre de pila)\b|^nombres?$/],
  ["apellido", /\b(last name|family name|surname|apellidos?)\b/],
  ["nombreCompleto", /\b(full name|nombre completo|your name|tu nombre)\b|^name$/],
  ["correo", /\b(e ?mail|correo)\b/],
  ["telefono", /\b(phone|telefono|celular|movil|whatsapp|mobile)\b/],
  ["linkedin", /\blinked ?in\b/],
  ["github", /\bgit ?hub\b/],
  ["twitter", /\b(twitter|x profile|perfil de x)\b/],
  ["portafolio", /\b(portfolio|portafolio|website|sitio web|personal site|pagina personal|pagina web)\b/],
  ["patrocinio", /\b(sponsor(ship)?|patrocinio|visa)\b/],
  ["autorizacion", /\b(authori[sz]ed to work|work authori[sz]ation|legally (able|eligible|authori[sz]ed|permitted)|right to work|eligible to work|autorizad[oa] para trabajar|permiso de trabajo|puedes trabajar legalmente)\b/],
  ["reubicacion", /\b(relocat\w*|reubica\w*|mudar(te|se)|cambiar de ciudad)\b/],
  [
    "tieneTitulo",
    /\b(do you (have|hold|possess)|have you (completed|earned|obtained|finished)|cuentas con|tienes|has (terminado|concluido))\b.*\b(degree|bachelor\w*|master\w*|diploma|ph ?d|titulo|licenciatura|maestria|doctorado|high school|preparatoria)\b/,
  ],
  [
    "nivelEstudios",
    /\b(highest (level of )?(education|degree|qualification)|education(al)? level|level of (education|study)|nivel (maximo )?(de )?estudios|nivel academico|grado (academico|maximo)|ultimo grado de estudios|escolaridad)\b|^(degree|degree type|titulo|grado|grado academico)$/,
  ],
  ["anioGraduacion", /\b(graduation (year|date)|year of graduation|year (you )?graduated|when did you graduate|ano de (graduacion|egreso)|fecha de (graduacion|egreso|titulacion))\b/],
  // «Carrera» sola también es «trayectoria» («cuéntanos de tu carrera»): solo cuando pregunta qué estudiaste.
  ["carrera", /\b(field of study|area of study|major|discipline|carrera universitaria|que carrera (estudiaste|cursaste)|nombre de la carrera|area de estudios?)\b/],
  ["escuela", /\b(school|university|college|alma mater|universidad|escuela|institucion educativa)\b/],
  // Antes que «salario»: «Salary currency» pregunta la moneda, no el monto. «Salary expectation in local currency» sí
  // pide el monto: la moneda solo cuenta si la pregunta no habla de cuánto.
  ["moneda", /^(?!.*\b(expectations?|expected|how much|amount|cuanto|monto|pretension\w*|expectativa)\b).*\b(currency|moneda|divisa)\b/],
  ["salario", /\b(salary|compensation|pay expectations?|pretension\w*|expectativa salarial|sueldo|salario|remuneracion|rate expectations?)\b/],
  ["fechaInicio", /\b(start date|when can you start|earliest start|available to start|notice period|disponibilidad|fecha de (inicio|ingreso)|cuando (puedes|podrias) (empezar|iniciar))\b/],
  ["aniosExperiencia", /\b(years of (relevant |professional |work )?experience|how many years|anos de experiencia|cuantos anos)\b/],
  ["ingles", /\b(english|ingles)\b/],
  ["carta", /\b(cover letter|carta de (presentacion|motivacion)|motivation letter)\b/],
  ["cv", /\b(resume|curriculum|cv)\b/],
  ["empresaActual", /\b(current (company|employer)|empresa actual|empleador actual|most recent (company|employer))\b/],
  ["puestoActual", /\b(current (job )?(title|role|position)|puesto actual|cargo actual)\b/],
  ["genero", /\b(gender|genero|sexo)\b/],
  ["etnia", /\b(race|ethnicity|etnia|hispanic|latino)\b/],
  ["discapacidad", /\b(disability|discapacidad)\b/],
  ["veterano", /\b(veteran|veterano)\b/],
  ["paisResidencia", /\b(country of residence|pais de residencia|country you (live|reside) in|en que pais vives|(what|which) country (are you|do you) (currently )?(based|located|living|live|reside|residing))\b|^(country|pais)( place of residence)?$/],
  ["ciudad", /\b(city|ciudad)\b/],
  ["ubicacion", /\b(location|ubicacion|where are you (currently )?(based|located)|donde (vives|resides)|current address|residencia)\b/],
];

const AÑOS_DE_ALGO =
  /\b(years? of (?!(relevant|professional|work|total|overall)\b)\w+( \w+)?( related)? experience|experience( do you have| you have| have you had)? (with|in|using|as|doing)\b|anos de experiencia (tienes )?(en|con|como|usando)\b)/;

/** «¿Cuál es tu LinkedIn? *» → «cual es tu linkedin»: sin acentos, signos ni asteriscos. */
export function normalizarEtiqueta(etiqueta: string): string {
  return prep(etiqueta)
    .folded.replace(/\((required|requerido|obligatorio|optional|opcional)\)/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .slice(0, 160);
}

export function clasificar(etiqueta: string, pistas: { nombre?: string; tipo?: string } = {}): Campo | null {
  const nombre = (pistas.nombre ?? "").toLowerCase();
  if (POR_NOMBRE[nombre]) return POR_NOMBRE[nombre];
  const url = /^urls\[(.+)\]$/.exec(nombre)?.[1];
  const e = normalizarEtiqueta(url ? `${url} ${etiqueta}` : etiqueta);
  if (e && PREGUNTA_OTRA_COSA.test(e)) return null;
  if (e) {
    for (const [campo, re] of REGLAS) {
      if (!re.test(e)) continue;
      // «Años de experiencia en ventas / con Python»: tus años totales no responden eso; queda para ti.
      if (campo === "aniosExperiencia" && AÑOS_DE_ALGO.test(e)) return null;
      return campo;
    }
  }
  if (pistas.tipo === "email") return "correo";
  if (pistas.tipo === "tel") return "telefono";
  return null;
}

export function idiomaDelFormulario(etiquetas: string[]): IdiomaForm {
  return detectarIdioma(prep(etiquetas.join(" ")).folded) === "es" ? "es" : "en";
}

// ---------------------------------------------------------------------------------------------------------------
// Valores

const INGLES_EN = { basico: "Basic", intermedio: "Intermediate", avanzado: "Advanced", nativo: "Native or bilingual" } as const;
const DISPONIBLE = {
  es: { inmediata: "De inmediato", "2-semanas": "En 2 semanas", "1-mes": "En 1 mes" },
  en: { inmediata: "Immediately", "2-semanas": "In 2 weeks", "1-mes": "In 1 month" },
} as const;

function nombrePais(iso: string | undefined, idioma: IdiomaForm): string | undefined {
  if (!iso) return undefined;
  try {
    return new Intl.DisplayNames([idioma], { type: "region" }).of(iso) ?? iso;
  } catch {
    return iso;
  }
}

/** Valor para un campo de texto libre. undefined = no lo sabemos: se deja para ti. */
export function valorTexto(campo: Campo, d: DatosAutollenado, idioma: IdiomaForm, hoy: Date): string | undefined {
  const r = d.respuestas;
  switch (campo) {
    case "nombreCompleto":
      return d.nombreCompleto || undefined;
    case "nombre":
    case "nombrePreferido":
      return d.nombre || undefined;
    case "apellido":
      return d.apellido || undefined;
    case "correo":
      return d.correo;
    case "telefono":
      return d.telefono;
    case "ciudad":
      return d.ciudad;
    case "ubicacion":
      return [d.ciudad, nombrePais(d.paisResidencia, idioma)].filter(Boolean).join(", ") || undefined;
    case "paisResidencia":
      return nombrePais(d.paisResidencia, idioma);
    case "linkedin":
      return d.linkedin;
    case "github":
      return d.github;
    case "twitter":
      return d.twitter;
    case "portafolio":
      return d.portafolio;
    case "empresaActual":
      return d.empresaActual;
    case "puestoActual":
      return d.puestoActual;
    case "salario": {
      const s = r.salario;
      if (!s) return undefined;
      const periodo = idioma === "es" ? ETIQUETAS.periodo[s.periodo] : { mes: "per month", año: "per year", hora: "per hour" }[s.periodo];
      return `${s.monto.toLocaleString(idioma === "es" ? "es-MX" : "en-US")} ${s.moneda} ${periodo}`;
    }
    case "moneda":
      return r.salario?.moneda;
    case "fechaInicio":
      if (!r.disponibilidad) return undefined;
      return r.disponibilidad === "fecha" ? fechaDeInicio(r, hoy) : DISPONIBLE[idioma][r.disponibilidad];
    case "aniosExperiencia":
      return r.aniosExperiencia === undefined ? undefined : String(r.aniosExperiencia);
    case "ingles":
      return r.nivelIngles ? (idioma === "es" ? ETIQUETAS.ingles[r.nivelIngles] : INGLES_EN[r.nivelIngles]) : undefined;
    case "carta":
      return d.carta;
    case "cv":
      return d.cvTexto;
    case "nivelEstudios":
      return d.estudios ? NOMBRE_NIVEL[idioma][d.estudios.nivel] : undefined;
    case "escuela":
      return d.estudios?.escuela;
    case "carrera":
      return d.estudios?.carrera;
    case "anioGraduacion":
      return d.estudios?.anioFin;
    // Las vacantes que te muestra la app salen de la bolsa pública de cada empresa.
    case "comoSupiste":
      return d.vacante ? (idioma === "es" ? "Bolsa de trabajo en línea" : "Online job board") : undefined;
    case "empleoEmpresa":
      return d.empleo?.empresa;
    case "empleoPuesto":
      return d.empleo?.puesto;
    case "empleoInicioAnio":
      return d.empleo?.inicio?.slice(0, 4);
    case "empleoFinAnio":
      return d.empleo?.fin?.slice(0, 4);
    default:
      return undefined;
  }
}

const ANUAL = /\b(annual|annually|yearly|per year|a year|anual|al ano|por ano)\b/;
const MENSUAL = /\b(monthly|per month|a month|mensual|al mes|por mes)\b/;

/**
 * Tu pretensión solo en número, para formularios que piden la moneda aparte o un campo numérico. Ajusta al periodo
 * que dice la pregunta («monthly», «annual») para que el número no quede doce veces arriba o abajo.
 */
export function montoSalario(d: DatosAutollenado, etiqueta: string): string | undefined {
  const s = d.respuestas.salario;
  if (!s) return undefined;
  const e = normalizarEtiqueta(etiqueta);
  const monto = s.periodo === "mes" && ANUAL.test(e) ? s.monto * 12 : s.periodo === "año" && MENSUAL.test(e) ? s.monto / 12 : s.monto;
  return String(Math.round(monto));
}

const PAIS_DEL_PUESTO = /\b(country|pais)\b.*\b(this|the|este|esta|el|la) (role|position|job|puesto|vacante)\b/;

/** ¿La pregunta habla de la empresa de esta vacante? «¿Has trabajado en una startup?» no pregunta por ella. */
function hablaDeLaEmpresa(etiqueta: string, empresa: string): boolean {
  const clave = normalizarEtiqueta(empresa.replace(/\b(job board|careers?|jobs|inc|llc|ltd)\b/gi, " "));
  return clave.length >= 3 && ` ${normalizarEtiqueta(etiqueta)} `.includes(` ${clave} `);
}

/** Sí/No para las preguntas cerradas. undefined = no lo sabemos. */
export function valorSiNo(campo: Campo, d: DatosAutollenado, etiqueta: string): boolean | undefined {
  const r = d.respuestas;
  const paisesPregunta = paisesDeTexto(etiqueta).paises;
  // «El país del puesto»: solo si la vacante es de un único país.
  if (!paisesPregunta.length && PAIS_DEL_PUESTO.test(normalizarEtiqueta(etiqueta)) && d.vacante?.paises.length === 1) paisesPregunta.push(d.vacante.paises[0]);
  const autorizadoAhi = paisesPregunta.length ? paisesPregunta.some((p) => r.paisesAutorizado.includes(p)) : undefined;
  switch (campo) {
    case "autorizacion":
      // Solo si la pregunta dice de qué país habla; «¿puedes trabajar aquí?» sin país se deja para ti.
      return autorizadoAhi;
    case "patrocinio":
      if (autorizadoAhi === true) return false;
      return r.requierePatrocinio;
    case "reubicacion":
      return r.reubicacion;
    case "viveEn": {
      const e = normalizarEtiqueta(etiqueta);
      // Tu país contesta por país o región. Por ciudad, o si también vale mudarse o estar fuera, queda para ti.
      if (!d.paisResidencia || !paisesPregunta.length || nombraCiudad(etiqueta) || /\b(willing|able|open|relocat\w*|outside|not|office|commut\w*|dispuest[oa]|fuera|mudar\w*|oficina)\b/.test(e)) return undefined;
      return paisesPregunta.includes(d.paisResidencia);
    }
    case "relacionPrevia":
      // Solo «no», solo si tú lo declaraste en tu perfil y tu CV no nombra a la empresa.
      if (r.relacionConEmpresas !== false || !d.vacante || !hablaDeLaEmpresa(etiqueta, d.vacante.empresa) || hablaDeLaEmpresa(d.cvTexto ?? "", d.vacante.empresa)) return undefined;
      return false;
    case "tieneTitulo": {
      // Sin título detectado no se contesta «no»: puede que tu CV simplemente no lo diga.
      const pide = nivelQuePide(etiqueta);
      return pide && d.estudios ? cumpleNivel(d.estudios.nivel, pide) : undefined;
    }
    default:
      return undefined;
  }
}

const SI = /^\s*(yes|si|sí|y)\b/i;
const NO = /^\s*(no|n)\b/i;
const DECLINAR = /(decline|prefer not|don.?t wish|do not wish|not (to )?(answer|disclose|self.?identify)|prefiero no|no deseo|no quiero (responder|decir)|rather not)/i;
const NIVELES_INGLES: Record<string, RegExp> = {
  basico: /(basic|basico|elementary|beginner|a1|a2)/i,
  intermedio: /(intermediate|intermedio|conversational|b1|b2)/i,
  avanzado: /(advanced|avanzado|fluent|fluido|professional|c1)/i,
  nativo: /(native|nativo|bilingual|bilingue|c2)/i,
};

/** Listas que escriben el nombre de la moneda en vez de su código. */
const NOMBRES_MONEDA: Partial<Record<string, RegExp>> = {
  MXN: /\b(mexican peso|peso mexicano|pesos mexicanos)\b/,
  USD: /\b(us dollar|u s dollar|dolar estadounidense|dolares estadounidenses|dolares americanos)\b/,
  EUR: /\b(euro|euros)\b/,
};

function indicePais(d: DatosAutollenado, opciones: string[]): number {
  if (!d.paisResidencia) return -1;
  const nombres = (["en", "es"] as const).map((l) => normalizarEtiqueta(nombrePais(d.paisResidencia, l) ?? ""));
  return opciones.findIndex((o) => nombres.includes(normalizarEtiqueta(o)) || o.trim().toUpperCase() === d.paisResidencia);
}

/** Índice de la opción a elegir en un select o grupo de radios; -1 si no sabemos cuál. */
export function elegirOpcion(campo: Campo | null, d: DatosAutollenado, etiqueta: string, opciones: string[]): number {
  const aprendida = d.aprendidas[normalizarEtiqueta(etiqueta)];
  if (aprendida !== undefined) {
    const i = opciones.findIndex((o) => normalizarEtiqueta(o) === normalizarEtiqueta(aprendida));
    if (i >= 0) return i;
  }
  if (!campo) return -1;
  const siNo = valorSiNo(campo, d, etiqueta);
  if (siNo !== undefined) return opciones.findIndex((o) => (siNo ? SI : NO).test(o));

  const r = d.respuestas;
  switch (campo) {
    case "genero":
    case "etnia":
    case "discapacidad":
    case "veterano": {
      const valor = r.diversidad[campo];
      if (valor === PREFIERO_NO_DECIR) return opciones.findIndex((o) => DECLINAR.test(o));
      return opciones.findIndex((o) => normalizarEtiqueta(o) === normalizarEtiqueta(valor));
    }
    case "ingles":
      return r.nivelIngles ? opciones.findIndex((o) => NIVELES_INGLES[r.nivelIngles as string].test(o)) : -1;
    case "moneda": {
      const codigo = r.salario?.moneda;
      if (!codigo) return -1;
      const exacta = opciones.findIndex((o) => o.trim().toUpperCase() === codigo);
      if (exacta >= 0) return exacta;
      const nombre = NOMBRES_MONEDA[codigo];
      return opciones.findIndex((o) => new RegExp(`\\b${codigo}\\b`, "i").test(o) || (nombre ? nombre.test(prep(o).folded) : false));
    }
    case "paisResidencia":
      return indicePais(d, opciones);
    case "aniosExperiencia": {
      const n = r.aniosExperiencia;
      if (n === undefined) return -1;
      // Rangos como «0-1», «2 - 4 years», «5+», «More than 10».
      return opciones.findIndex((o) => {
        const nums = (o.match(/\d+/g) ?? []).map(Number);
        if (!nums.length) return false;
        if (/\+|more|mas|or more|o mas/i.test(o)) return n >= nums[0];
        if (/less|menos|under/i.test(o)) return n < nums[0];
        return nums.length >= 2 ? n >= nums[0] && n <= nums[1] : n === nums[0];
      });
    }
    case "ubicacion":
      return indicePais(d, opciones);
    case "comoSupiste":
      return d.vacante ? opciones.findIndex((o) => /\b(job boards?|bolsas? de (trabajo|empleo))\b/i.test(o)) : -1;
    case "empleoInicioMes":
    case "empleoFinMes": {
      const mes = Number((campo === "empleoInicioMes" ? d.empleo?.inicio : d.empleo?.fin)?.slice(5, 7));
      if (!mes) return -1;
      const nombres = ["en", "es"].map((l) => new Intl.DateTimeFormat(l, { month: "long", timeZone: "UTC" }).format(new Date(Date.UTC(2020, mes - 1, 1))).toLowerCase());
      return opciones.findIndex((o) => nombres.includes(o.trim().toLowerCase()) || Number(o) === mes);
    }
    case "nivelEstudios":
      return d.estudios ? opcionDeNivel(d.estudios.nivel, opciones) : -1;
    case "escuela":
    case "carrera": {
      const valor = campo === "escuela" ? d.estudios?.escuela : d.estudios?.carrera;
      return valor ? opciones.findIndex((o) => normalizarEtiqueta(o) === normalizarEtiqueta(valor)) : -1;
    }
    default:
      return -1;
  }
}
