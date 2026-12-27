import { clasificar, elegirOpcion, idiomaDelFormulario, montoSalario, normalizarEtiqueta, valorSiNo, valorTexto, type Campo, type DatosAutollenado, type IdiomaForm } from "./campos";
import { MARCA_IA } from "./respuestaIa";

type Tipo = "texto" | "area" | "numero" | "fecha" | "select" | "radio" | "checkbox" | "archivo" | "combobox";

export interface Control {
  el: HTMLElement;
  tipo: Tipo;
  etiqueta: string;
  nombre: string;
  requerido: boolean;
  campo: Campo | null;
  /** Radios y selects: texto de cada opción y el elemento que la activa. */
  opciones: { texto: string; el: HTMLElement }[];
}

export type EstadoCampo = "llenado" | "ya-tenia" | "pendiente";

export interface ResultadoCampo {
  etiqueta: string;
  campo: Campo | null;
  estado: EstadoCampo;
  requerido: boolean;
}

export interface Archivos {
  cv?: File;
  carta?: File;
}

// ---------------------------------------------------------------------------------------------------------------
// Lectura del formulario

const texto = (el: Element | null | undefined) => (el?.textContent ?? "").replace(/\s+/g, " ").trim();
const limpiar = (s: string) => s.replace(/[*✱]/g, "").replace(/\s+/g, " ").trim().slice(0, 200);
const escapar = (s: string) => s.replace(/(["\\])/g, "\\$1");
const IGNORAR = /captcha|recaptcha|hcaptcha/i;
const ETIQUETAS_SELECTOR = "legend, label, .application-label, [class*='label'], [class*='Label']";

function labelFor(el: HTMLElement): Element | null {
  return el.id ? el.ownerDocument.querySelector(`label[for="${escapar(el.id)}"]`) : null;
}

/** Primera etiqueta dentro de `nodo` que no envuelve controles (así no toma la etiqueta de una opción). */
function etiquetaDeContenedor(nodo: Element, excepto?: Element): Element | null {
  for (const l of Array.from(nodo.querySelectorAll(ETIQUETAS_SELECTOR))) {
    if (excepto && l.contains(excepto)) continue;
    if (l.querySelector("input, select, textarea")) continue;
    if (texto(l)) return l;
  }
  return null;
}

/** Texto de la pregunta de un campo: <label for>, aria-labelledby, <label> contenedora o la etiqueta más cercana. */
export function etiquetaDe(el: HTMLElement): string {
  const doc = el.ownerDocument;
  const ids = el.getAttribute("aria-labelledby");
  if (ids) {
    const t = ids.split(/\s+/).map((id) => texto(doc.getElementById(id))).join(" ");
    if (t.trim()) return limpiar(t);
  }
  const lf = labelFor(el);
  if (texto(lf)) return limpiar(texto(lf));
  const tipo = el.getAttribute("type");
  const envolvente = el.closest("label");
  // Lever mete en la misma etiqueta los avisos de su buscador de ciudades: la pregunta es solo el título.
  const titulo = envolvente?.querySelector(".application-label");
  if (titulo && texto(titulo)) return limpiar(texto(titulo));
  if (envolvente && tipo !== "radio" && tipo !== "checkbox" && texto(envolvente)) return limpiar(texto(envolvente));
  const aria = el.getAttribute("aria-label");
  if (aria?.trim()) return limpiar(aria);
  // Sube hasta 5 niveles buscando la etiqueta de la pregunta (Lever: .application-label; otros: legend, label).
  // Se detiene al llegar a un contenedor con otros campos: su etiqueta sería de otra pregunta.
  let nodo: HTMLElement | null = el.parentElement;
  for (let i = 0; nodo && i < 5; i++, nodo = nodo.parentElement) {
    if (nodo.querySelectorAll("input:not([type='hidden']), select, textarea").length > 1) break;
    const l = etiquetaDeContenedor(nodo, el);
    if (l) return limpiar(texto(l));
  }
  return limpiar(el.getAttribute("placeholder") ?? el.getAttribute("name") ?? "");
}

/** Texto crudo de la etiqueta (con su asterisco), para saber si el campo es obligatorio. */
function etiquetaDeCampo(el: HTMLElement): Element | null {
  const lf = labelFor(el);
  if (lf) return lf;
  const q = el.closest("li, fieldset, .field, .application-question, [class*='field'], [class*='Field']");
  return q ? etiquetaDeContenedor(q, el) : null;
}

/** Ashby no pone asterisco en el texto: marca lo obligatorio con una clase en la etiqueta. */
const conClaseRequerido = (l: Element | null) => /(^|[\s_])required([\s_]|$)/i.test(l?.getAttribute("class") ?? "");

/** Texto de una zona para soltar archivos («Drag & drop file or Browse»): no dice qué archivo pide. */
const ZONA_ARCHIVO = /^(drag|drop|arrastra|suelta|browse|choose|select|selecciona|upload|sube|attach|adjunta)\b/i;

/**
 * La pregunta de un campo de archivo cuya etiqueta es la de su zona para soltar: el texto del contenedor que ya dice
 * qué archivo es («Include your resume»), sin pasar a uno que tenga otros campos.
 */
function preguntaDeArchivo(el: HTMLElement, generica: string): string {
  let nodo: HTMLElement | null = el.parentElement;
  for (let i = 0; nodo && i < 6; i++, nodo = nodo.parentElement) {
    if (nodo.querySelectorAll("input:not([type='hidden']), select, textarea").length > 1) break;
    const t = limpiar(texto(nodo).replace(generica, " "));
    if (t && clasificar(t, {})) return t;
  }
  return generica;
}

function esRequerido(el: HTMLElement): boolean {
  return (el as HTMLInputElement).required || el.getAttribute("aria-required") === "true" || conClaseRequerido(etiquetaDeCampo(el)) || /[*✱]/.test(etiquetaDeCampo(el)?.textContent ?? "");
}

/**
 * La pregunta de un grupo de radios/casillas está en el contenedor de todas sus opciones, no en la etiqueta de cada
 * una. Sube hasta encontrarla sin pasar a un contenedor que ya incluya campos de otra pregunta.
 */
function preguntaDeGrupo(grupo: HTMLInputElement[]): Element | null {
  let nodo: HTMLElement | null = grupo[0].parentElement;
  while (nodo && !grupo.every((g) => nodo?.contains(g))) nodo = nodo.parentElement;
  for (let i = 0; nodo && i < 4; i++, nodo = nodo.parentElement) {
    const ajenos = Array.from(nodo.querySelectorAll("input:not([type='hidden']), select, textarea")).filter((x) => !grupo.includes(x as HTMLInputElement));
    if (ajenos.length) break;
    const l = etiquetaDeContenedor(nodo);
    if (l) return l;
  }
  return null;
}

function opcionDeRadio(input: HTMLInputElement): string {
  return texto(labelFor(input)) || texto(input.closest("label")) || input.value;
}

/** Todos los campos del formulario, con su pregunta, si son obligatorios y qué dato les toca. */
export function escanear(raiz: ParentNode): Control[] {
  const controles: Control[] = [];
  const gruposVistos = new Set<string>();
  for (const el of Array.from(raiz.querySelectorAll<HTMLElement>("input, textarea, select"))) {
    const tipoAttr = (el.getAttribute("type") ?? "").toLowerCase();
    const nombre = el.getAttribute("name") ?? el.id ?? "";
    if (tipoAttr === "hidden" || tipoAttr === "submit" || tipoAttr === "button" || (el as HTMLInputElement).disabled) continue;
    if (IGNORAR.test(nombre) || IGNORAR.test(el.id) || el.closest(SI_NO)) continue;
    // react-select añade un input oculto solo para la validación del navegador; la pregunta ya está en su combobox.
    if (!nombre && el.getAttribute("aria-hidden") === "true" && el.parentElement?.querySelector("[role='combobox'][aria-required='true']")) continue;

    if (tipoAttr === "radio" || tipoAttr === "checkbox") {
      const clave = `${tipoAttr}:${nombre}`;
      if (!nombre || gruposVistos.has(clave)) continue;
      gruposVistos.add(clave);
      // Sin `name`, `nombre` es el id y el selector no encontraría a nadie: el grupo es la casilla sola.
      const grupo = el.hasAttribute("name")
        ? Array.from(raiz.querySelectorAll<HTMLInputElement>(`input[type="${tipoAttr}"][name="${escapar(nombre)}"]`))
        : [el as HTMLInputElement];
      const l = preguntaDeGrupo(grupo);
      const cruda = l?.textContent ?? "";
      const pregunta = limpiar(cruda) || etiquetaDe(grupo[0]);
      controles.push({
        el: grupo[0],
        tipo: tipoAttr,
        etiqueta: pregunta,
        nombre,
        requerido: grupo.some((g) => g.required) || /[*✱]/.test(cruda),
        campo: clasificar(pregunta, { nombre }),
        opciones: grupo.map((g) => ({ texto: opcionDeRadio(g), el: g })),
      });
      continue;
    }

    const propia = etiquetaDe(el);
    const etiqueta = tipoAttr === "file" && ZONA_ARCHIVO.test(propia) ? preguntaDeArchivo(el, propia) : propia;
    const tag = el.tagName.toLowerCase();
    const tipo: Tipo =
      tag === "select" ? "select"
      : tag === "textarea" ? "area"
      : tipoAttr === "file" ? "archivo"
      : el.getAttribute("role") === "combobox" || el.matches(BUSCADOR_LEVER) ? "combobox"
      : tipoAttr === "number" ? "numero"
      : tipoAttr === "date" ? "fecha"
      : "texto";
    controles.push({
      el,
      tipo,
      etiqueta,
      nombre,
      requerido: esRequerido(el),
      campo: clasificar(etiqueta, { nombre, tipo: tipoAttr }),
      opciones:
        tipo === "select"
          ? Array.from((el as HTMLSelectElement).options)
              .filter((o) => o.value !== "")
              .map((o) => ({ texto: o.text.trim(), el: o as unknown as HTMLElement }))
          : [],
    });
  }
  // Las preguntas de sí o no de Ashby son dos botones, no campos.
  for (const caja of Array.from(raiz.querySelectorAll<HTMLElement>(SI_NO))) {
    const botones = Array.from(caja.querySelectorAll<HTMLElement>("button[data-option]"));
    const l = caja.parentElement ? etiquetaDeContenedor(caja.parentElement) : null;
    if (!botones.length || !l) continue;
    const etiqueta = limpiar(texto(l));
    const nombre = caja.querySelector("input")?.getAttribute("name") ?? "";
    controles.push({ el: botones[0], tipo: "radio", etiqueta, nombre, requerido: conClaseRequerido(l), campo: clasificar(etiqueta, { nombre }), opciones: botones.map((b) => ({ texto: texto(b), el: b })) });
  }
  return controles;
}

/** El buscador de ciudades de Lever: lo escrito no vale hasta elegir una sugerencia, que guarda en un campo oculto. */
const BUSCADOR_LEVER = "input.location-input";
const SI_NO = ".ashby-application-form-input-yesno";
const marcada = (el: HTMLElement) => (el as HTMLInputElement).checked || el.getAttribute("aria-pressed") === "true";

// ---------------------------------------------------------------------------------------------------------------
// Escritura compatible con React (los tres ATS usan componentes controlados)

function avisar(el: HTMLElement) {
  el.dispatchEvent(new Event("input", { bubbles: true }));
  el.dispatchEvent(new Event("change", { bubbles: true }));
  el.dispatchEvent(new Event("blur", { bubbles: true }));
}

function fijar(el: HTMLElement, valor: string) {
  const vista = el.ownerDocument.defaultView as (Window & typeof globalThis) | null;
  const proto = el.tagName === "TEXTAREA" ? vista?.HTMLTextAreaElement.prototype : el.tagName === "SELECT" ? vista?.HTMLSelectElement.prototype : vista?.HTMLInputElement.prototype;
  const setter = proto ? Object.getOwnPropertyDescriptor(proto, "value")?.set : undefined;
  if (setter) setter.call(el, valor);
  else (el as HTMLInputElement).value = valor;
}

export function asignarValor(el: HTMLElement, valor: string) {
  fijar(el, valor);
  avisar(el);
}

function tieneValor(c: Control): boolean {
  if (c.tipo === "radio" || c.tipo === "checkbox") return c.opciones.some((o) => marcada(o.el));
  if (c.tipo === "archivo") return ((c.el as HTMLInputElement).files?.length ?? 0) > 0;
  if (c.tipo === "combobox") return elegidoEn(c.el) !== "";
  return ((c.el as HTMLInputElement).value ?? "").trim() !== "";
}

/** ¿El formulario ya tiene tu CV? Greenhouse quita el campo al recibir el archivo y deja solo su nombre. */
export function cvAdjunto(raiz: ParentNode): boolean {
  if (escanear(raiz).some((c) => c.campo === "cv" && tieneValor(c))) return true;
  return Array.from(raiz.querySelectorAll(".file-upload")).some((zona) => {
    const nombre = zona.querySelector(".file-upload__filename");
    return texto(nombre) !== "" && clasificar(limpiar(texto(zona).replace(texto(nombre), " ")), {}) === "cv";
  });
}

function adjuntar(input: HTMLInputElement, archivo: File): boolean {
  try {
    const vista = input.ownerDocument.defaultView as (Window & typeof globalThis) | null;
    const DT = vista?.DataTransfer ?? (globalThis as { DataTransfer?: typeof DataTransfer }).DataTransfer;
    if (!DT) return false;
    const dt = new DT();
    dt.items.add(archivo);
    input.files = dt.files;
    avisar(input);
    return (input.files?.length ?? 0) > 0;
  } catch {
    return false;
  }
}

/** «Salary (numbers only)»: la pregunta pide el monto sin texto. */
const SOLO_NUMEROS = /\b(numbers? only|only numbers?|numeric|digits only|solo numeros|unicamente numeros|solamente numeros|sin (simbolos|comas|letras)|without (symbols|commas|letters))\b/;

/**
 * @param montoSolo el formulario pide la moneda en otro campo: el sueldo va solo en número.
 */
function llenarControl(c: Control, d: DatosAutollenado, archivos: Archivos, idioma: IdiomaForm, hoy: Date, montoSolo: boolean): boolean {
  switch (c.tipo) {
    case "archivo": {
      const archivo = c.campo === "cv" ? archivos.cv : c.campo === "carta" ? archivos.carta : undefined;
      return archivo ? adjuntar(c.el as HTMLInputElement, archivo) : false;
    }
    case "select": {
      const i = elegirOpcion(c.campo, d, c.etiqueta, c.opciones.map((o) => o.texto));
      if (i < 0) return false;
      asignarValor(c.el, (c.opciones[i].el as unknown as HTMLOptionElement).value);
      return true;
    }
    case "radio": {
      const i = elegirOpcion(c.campo, d, c.etiqueta, c.opciones.map((o) => o.texto));
      if (i < 0) return false;
      c.opciones[i].el.click();
      // Los botones de sí o no se marcan al redibujar la página; `verificar` lo confirma después.
      return c.opciones[i].el.tagName === "BUTTON" || marcada(c.opciones[i].el);
    }
    case "checkbox":
      // «Current role» en el historial de Greenhouse no acepta nada: dice que sigues en ese empleo.
      if (/^current-role-0/.test(c.nombre) && d.empleo?.inicio && !d.empleo.fin) {
        c.el.click();
        return marcada(c.el);
      }
      return false;
    case "combobox":
      // Las casillas (a menudo aceptar términos) quedan siempre para ti; las listas a la medida se abren después, en
      // `elegirSugerencias` y `elegirListas`, porque hay que esperar a que la página muestre sus opciones.
      return false;
    default: {
      const aprendida = d.aprendidas[normalizarEtiqueta(c.etiqueta)];
      const soloMonto = c.campo === "salario" && aprendida === undefined && (montoSolo || c.tipo === "numero" || SOLO_NUMEROS.test(normalizarEtiqueta(c.etiqueta)));
      let v = soloMonto ? montoSalario(d, c.etiqueta) : (aprendida ?? (c.campo ? valorTexto(c.campo, d, idioma, hoy) : undefined));
      if (v === undefined && c.tipo === "texto" && c.campo) {
        const siNo = valorSiNo(c.campo, d, c.etiqueta);
        if (siNo !== undefined) v = siNo ? (idioma === "es" ? "Sí" : "Yes") : "No";
      }
      if (v === undefined) return false;
      if (c.tipo === "numero") v = v.replace(/[^\d.]/g, "");
      if (c.tipo === "fecha" && !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
      if (!v) return false;
      asignarValor(c.el, v);
      return true;
    }
  }
}

/**
 * Llena lo que sabe y deja lo demás marcado. Nunca toca un campo que ya tiene valor, nunca marca casillas de términos
 * y aquí no envía nada: eso se decide en envioAuto.ts.
 */
export function llenarFormulario(raiz: ParentNode, d: DatosAutollenado, archivos: Archivos, hoy = new Date()): ResultadoCampo[] {
  const controles = escanear(raiz);
  const idioma = idiomaDelFormulario(controles.map((c) => c.etiqueta));
  const montoSolo = controles.some((c) => c.campo === "moneda");
  return controles.map((c) => {
    const base = { etiqueta: c.etiqueta, campo: c.campo, requerido: c.requerido };
    if (tieneValor(c)) return { ...base, estado: "ya-tenia" as const };
    return { ...base, estado: llenarControl(c, d, archivos, idioma, hoy, montoSolo) ? ("llenado" as const) : ("pendiente" as const) };
  });
}

const SUGERENCIA = "[role='option'], .dropdown-location";

/**
 * Buscadores (ubicación y similares): escribe lo que contestaste antes, o tu ciudad, y elige la sugerencia igual a tu
 * respuesta; si no la hay, la de tu país; si no, la primera. Sin sugerencias, el campo queda vacío. Devuelve cuántos llenó.
 */
export async function elegirSugerencias(doc: Document, d: DatosAutollenado, espera = 5000): Promise<number> {
  const region = (l: string) => (d.paisResidencia ? normalizarEtiqueta(new Intl.DisplayNames([l], { type: "region" }).of(d.paisResidencia) ?? "") : "");
  const paises = [region("en"), region("es")].filter(Boolean);
  let llenos = 0;
  for (const c of escanear(doc)) {
    if (c.tipo !== "combobox" || tieneValor(c)) continue;
    const aprendida = d.aprendidas[normalizarEtiqueta(c.etiqueta)];
    const buscar = aprendida ?? (c.campo === "ubicacion" || c.campo === "ciudad" ? d.ciudad : c.campo === "escuela" ? d.estudios?.escuela : undefined);
    if (!buscar) continue;
    // La página puede tener otras listas (en Greenhouse, los países del teléfono): solo cuentan las de este campo.
    const previas = new Set(doc.querySelectorAll(SUGERENCIA));
    const propias = () => {
      const lista = doc.getElementById(c.el.getAttribute("aria-controls") ?? c.el.getAttribute("aria-owns") ?? "");
      const todas = Array.from((lista ?? doc).querySelectorAll<HTMLElement>(SUGERENCIA));
      return lista ? todas : todas.filter((o) => !previas.has(o));
    };
    // react-select no muestra sugerencias si su lista no se abrió antes con un clic.
    await pulsar(abridorDe(c.el) ?? c.el);
    c.el.focus();
    fijar(c.el, buscar.split(",")[0]);
    c.el.dispatchEvent(new Event("input", { bubbles: true })); // sin «blur»: cerraría las sugerencias
    // El buscador de Lever no escucha «input» sino las teclas.
    for (const tipo of ["keydown", "keyup"]) c.el.dispatchEvent(new KeyboardEvent(tipo, { bubbles: true, key: buscar.at(-1) }));
    let opciones: HTMLElement[] = [];
    for (let t = 0; !opciones.length && t < espera; t += 250) {
      await new Promise((r) => setTimeout(r, 250));
      opciones = propias();
    }
    const con = (f: (s: string) => boolean) => opciones.find((o) => f(normalizarEtiqueta(texto(o))));
    const elegir = () => (aprendida ? con((s) => s === normalizarEtiqueta(aprendida)) : undefined) ?? (c.campo === "escuela" ? con((s) => s === normalizarEtiqueta(buscar)) : (con((s) => paises.some((p) => s.includes(p))) ?? opciones[0]));
    // La lista se redibuja mientras llegan resultados y el clic puede caer en una opción que ya no existe: se confirma
    // que quedó elegida y, si no, se intenta con la lista de ese momento.
    let elegida = false;
    for (let intento = 0; !elegida && intento < 3; intento++) {
      if (intento) opciones = propias();
      const opcion = elegir();
      if (!opcion) break;
      if (intento) await pulsar(opcion);
      else opcion.click();
      await esperar(200);
      elegida = tieneValor(c);
    }
    if (elegida) llenos++;
    else asignarValor(c.el, "");
  }
  return llenos;
}

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Un clic como el de una persona. react-select (Greenhouse) no abre su menú con `click()` ni con teclas sintéticas:
 * escucha la secuencia completa de puntero y ratón, con el botón apretado en `mousedown`.
 */
async function pulsar(el: HTMLElement) {
  const V = (el.ownerDocument.defaultView ?? globalThis) as typeof globalThis;
  const r = el.getBoundingClientRect();
  const base = { bubbles: true, cancelable: true, composed: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, button: 0 };
  const puntero = (tipo: string, buttons: number) => el.dispatchEvent(new (V.PointerEvent ?? V.MouseEvent)(tipo, { ...base, buttons, pointerType: "mouse", isPrimary: true }));
  const raton = (tipo: string, buttons: number) => el.dispatchEvent(new V.MouseEvent(tipo, { ...base, buttons }));
  puntero("pointerover", 0);
  puntero("pointerenter", 0);
  raton("mouseover", 0);
  puntero("pointerdown", 1);
  raton("mousedown", 1);
  await esperar(50);
  puntero("pointerup", 0);
  raton("mouseup", 0);
  raton("click", 0);
}

/** Lo que abre la lista de un react-select: el botón «Toggle flyout» de Greenhouse o, si no hay, el control entero. */
function abridorDe(el: HTMLElement): HTMLElement | null {
  const control = el.closest<HTMLElement>("[class*='control']");
  return control?.parentElement?.querySelector<HTMLElement>("button[aria-label*='flyout' i]") ?? control;
}

const OPCION = "[role='option'], [id*='-option-']";

/**
 * Listas desplegables a la medida (react-select de Greenhouse: nivel de inglés, moneda, sí o no): abre cada una que
 * sabemos contestar, lee sus opciones y elige la tuya. Si ninguna corresponde, la cierra sin elegir. Devuelve cuántas llenó.
 */
export async function elegirListas(doc: Document, d: DatosAutollenado, espera = 3000): Promise<number> {
  let llenas = 0;
  for (const c of escanear(doc)) {
    if (c.tipo !== "combobox" || tieneValor(c)) continue;
    if (!c.campo && d.aprendidas[normalizarEtiqueta(c.etiqueta)] === undefined) continue;
    const abridor = abridorDe(c.el);
    if (!abridor) continue;
    // Otras listas de la página (los países del teléfono) siempre están ahí: solo cuentan las opciones de esta.
    const previas = new Set(doc.querySelectorAll(OPCION));
    const propias = () => {
      const lista = doc.getElementById(c.el.getAttribute("aria-controls") ?? "");
      const todas = Array.from((lista ?? doc).querySelectorAll<HTMLElement>(OPCION));
      return lista ? todas : todas.filter((o) => !previas.has(o));
    };
    await pulsar(abridor);
    let opciones: HTMLElement[] = [];
    for (let t = 0; !opciones.length && t < espera; t += 150) {
      await esperar(150);
      opciones = propias();
    }
    const i = elegirOpcion(c.campo, d, c.etiqueta, opciones.map((o) => texto(o)));
    if (i >= 0) {
      opciones[i].click();
      await esperar(50);
      if (tieneValor(c)) {
        llenas++;
        continue;
      }
    }
    if (c.el.getAttribute("aria-expanded") === "true") await pulsar(abridor);
    c.el.blur();
  }
  return llenas;
}

/** Lo elegido en un buscador: en el propio campo o, en los de Greenhouse, en una etiqueta a un lado. */
function elegidoEn(el: HTMLElement): string {
  if (el.matches(BUSCADOR_LEVER)) return el.parentElement?.querySelector<HTMLInputElement>("input[name='selectedLocation']")?.value ? (el as HTMLInputElement).value.trim() : "";
  const aparte = el.closest("[class*='control']")?.querySelector("[class*='single-value'], [class*='singleValue'], [class*='multi-value']");
  // En react-select (Greenhouse) lo escrito no cuenta hasta elegir una opción.
  if (el.classList.contains("select__input")) return texto(aparte);
  return (el as HTMLInputElement).value.trim() || texto(aparte);
}

// ---------------------------------------------------------------------------------------------------------------
// Verificación antes de enviar

export const MARCA_FALTA = "data-empleatech-falta";

/** Relee el formulario: los obligatorios vacíos se marcan en la página y se devuelven para mostrarlos. */
export function verificar(raiz: ParentNode): Control[] {
  const faltan: Control[] = [];
  for (const c of escanear(raiz)) {
    const marcar = c.tipo === "radio" || c.tipo === "checkbox" ? ((c.el.closest(`fieldset, li, [role='radiogroup'], ${SI_NO}`) as HTMLElement | null) ?? c.el) : c.el;
    if (c.requerido && !tieneValor(c)) {
      marcar.setAttribute(MARCA_FALTA, "1");
      marcar.style.outline = "2px solid #fb7185";
      marcar.style.outlineOffset = "2px";
      faltan.push(c);
    } else if (marcar.hasAttribute(MARCA_FALTA)) {
      marcar.removeAttribute(MARCA_FALTA);
      marcar.style.outline = "";
    }
  }
  return faltan;
}

// ---------------------------------------------------------------------------------------------------------------
// Aprender de tus correcciones y detectar el envío

const DATOS_PERSONALES = new Set<Campo>(["nombreCompleto", "nombre", "apellido", "nombrePreferido", "correo", "telefono", "cv", "carta"]);

/**
 * Lo que respondiste a mano en preguntas que no reconocimos (o corregiste), para usarlo la próxima vez.
 * No guarda datos personales ni archivos: esos ya viven en tu perfil.
 */
export function capturarRespuestas(raiz: ParentNode): { clave: string; etiqueta: string; valor: string }[] {
  const out: { clave: string; etiqueta: string; valor: string }[] = [];
  for (const c of escanear(raiz)) {
    if (c.tipo === "archivo" || (c.campo && DATOS_PERSONALES.has(c.campo))) continue;
    let valor = "";
    if (c.tipo === "radio") valor = c.opciones.find((o) => marcada(o.el))?.texto ?? "";
    else if (c.tipo === "select") {
      const s = c.el as HTMLSelectElement;
      valor = s.selectedIndex >= 0 && s.value ? s.options[s.selectedIndex].text.trim() : "";
    } else if (c.tipo === "combobox") valor = elegidoEn(c.el);
    else if (c.tipo !== "checkbox") valor = ((c.el as HTMLInputElement).value ?? "").trim();
    const clave = normalizarEtiqueta(c.etiqueta);
    // Lo que escribió la IA y no corregiste habla de esta vacante: no se repite tal cual en la siguiente.
    if (c.el.getAttribute(MARCA_IA) === valor) continue;
    if (valor && clave.length >= 4) out.push({ clave, etiqueta: c.etiqueta, valor: valor.slice(0, 2000) });
  }
  return out;
}

const EXITO_URL = /(\/thanks|\/thank-you|confirmation|\/submitted|application_confirmation|\/success)/i;
const EXITO_TEXTO = /(thank you for (applying|your application)|thanks for (applying|your application)|application (has been |was )?(successfully )?(received|submitted)|was successfully submitted|we.?ve received your application|gracias por (tu )?(postulaci|aplicar|tu solicitud)|hemos recibido tu (postulaci|solicitud|aplicaci))/i;

/** ¿La página dice que la postulación se envió? (cambia de URL o muestra un mensaje de confirmación). */
export function parecePostulacionEnviada(url: string, textoPagina: string): boolean {
  return EXITO_URL.test(url) || EXITO_TEXTO.test(textoPagina.slice(0, 20_000));
}
