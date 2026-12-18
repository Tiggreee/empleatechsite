/**
 * Panel de EmpleaTech sobre los formularios de Greenhouse, Lever y Ashby. Llena lo que sabe, marca lo que falta,
 * envía cuando está completo (con tu aprobación las primeras veces), registra la postulación y aprende tus respuestas.
 */
import { idiomaDelFormulario, type DatosAutollenado } from "@/core/autollenado/campos";
import { asignarValor, capturarRespuestas, elegirListas, elegirSugerencias, escanear, llenarFormulario, parecePostulacionEnviada, verificar } from "@/core/autollenado/dom";
import { CLAVE_ENVIO, decidirEnvio, estadoDeHoy, SUPERVISADAS, TOPE_DIARIO, type EstadoEnvio } from "@/core/autollenado/envioAuto";
import { MARCA_IA, SUPERVISADAS_IA, fuentesDe, pedidoPara, preguntasAbiertas, respuestaValida, type PedidoIa, type VacanteIa } from "@/core/autollenado/respuestaIa";
import { claveDePostulacion } from "@/core/autollenado/url";
import type { ModoEnvio } from "@/core/reporte/reporteDiario";
import { Panel, esc, mensaje } from "./panel";

interface Archivo {
  nombre: string;
  tipo: string;
  base64: string;
}
interface Respuesta {
  datos: DatosAutollenado;
  vacante?: VacanteIa;
  archivos: { cv?: Archivo; carta?: Archivo };
  enProceso?: string;
}

const PENDIENTE = "empleatech-envio";
const MIN_CAMPOS = 3;
const CLAVE_BITACORA = "bitacoraEnvios";
const ESPERA_MS = 8000;

async function leerEstado(): Promise<EstadoEnvio> {
  const guardado = await chrome.storage.local.get(CLAVE_ENVIO);
  return estadoDeHoy(guardado[CLAVE_ENVIO] as Partial<EstadoEnvio> | undefined);
}

const guardarEstado = (e: EstadoEnvio) => chrome.storage.local.set({ [CLAVE_ENVIO]: e });

interface Envio {
  url: string;
  fecha: string;
}

const leerBitacora = async () => ((await chrome.storage.local.get(CLAVE_BITACORA))[CLAVE_BITACORA] ?? []) as Envio[];
const misma = (a: string, b: string) => (claveDePostulacion(a) ?? a) === (claveDePostulacion(b) ?? b);

/** Qué se mandó, a dónde y cuándo: las últimas 100, para revisarlas después. */
async function anotar(url: string) {
  const previo = await leerBitacora();
  const registro = { url, fecha: new Date().toISOString(), respuestas: capturarRespuestas(document) };
  await chrome.storage.local.set({ [CLAVE_BITACORA]: [...previo, registro].slice(-100) });
}

/**
 * Vuelve a revisar justo antes de enviar: el formulario pudo cambiar mientras esperaba.
 * `sola`: la mandó la cuenta regresiva del automático, no tu clic.
 */
async function enviar(p: Panel, supervisada: boolean, sola = false) {
  const estado = await leerEstado();
  const d = decidirEnvio(document, location.hostname, estado);
  if (!d.puede) return p.mostrar(`<p class="error">No lo envié. ${esc(d.motivo)}</p>`);
  await anotar(location.href);
  modoPendiente = sola ? "automatica" : "aprobada";
  const conIa = supervisada && conRespuestasIa();
  await guardarEstado({
    ...estado,
    enviadasHoy: estado.enviadasHoy + 1,
    supervisadas: estado.supervisadas + (supervisada ? 1 : 0),
    iaAprobadas: estado.iaAprobadas + (conIa ? 1 : 0),
  });
  d.boton.click();
}

// ---------------------------------------------------------------------------------------------------------------
// Preguntas abiertas con IA local

/** ¿Quedó en el formulario alguna respuesta que escribió la IA y no has cambiado? */
const conRespuestasIa = () => Array.from(document.querySelectorAll<HTMLInputElement>(`[${MARCA_IA}]`)).some((el) => el.getAttribute(MARCA_IA) === el.value);

interface ModeloChrome {
  availability(): Promise<string>;
  create(o: { initialPrompts: { role: "system"; content: string }[] }): Promise<{ prompt(t: string): Promise<string>; destroy(): void }>;
}

/** Sin Ollama: la IA que trae Chrome (Gemini Nano), si ya está en tu equipo. No se descarga desde aquí. */
async function redactarEnChrome(p: PedidoIa): Promise<string> {
  const lm = (globalThis as { LanguageModel?: ModeloChrome }).LanguageModel;
  if (!lm || (await lm.availability()) !== "available") throw new Error("Sin IA en Chrome.");
  const sesion = await lm.create({ initialPrompts: [{ role: "system", content: p.sistema }] });
  try {
    return await sesion.prompt(p.usuario);
  } finally {
    sesion.destroy();
  }
}

/**
 * Contesta con tu IA local las preguntas abiertas obligatorias. Cada respuesta se valida (nada de plantillas ni de
 * «no tengo experiencia»); la que no pasa queda vacía para ti. Devuelve cuántas escribió.
 */
async function responderAbiertas(p: Panel, r: Respuesta): Promise<number> {
  const controles = escanear(document);
  const abiertas = preguntasAbiertas(controles, r.datos);
  if (!abiertas.length) return 0;
  const idioma = idiomaDelFormulario(controles.map((c) => c.etiqueta));
  let escritas = 0;
  for (const [i, c] of abiertas.entries()) {
    p.mostrar(`<p>Escribiendo con tu IA la respuesta ${i + 1} de ${abiertas.length}…</p>`);
    const pedido = pedidoPara(c.etiqueta, r.datos, r.vacante, idioma);
    const texto = await mensaje<string>({ tipo: "redactar", ...pedido }).catch(() => redactarEnChrome(pedido).catch(() => ""));
    const valida = respuestaValida(texto, fuentesDe(r.datos, r.vacante, c.etiqueta));
    if (!valida) continue;
    asignarValor(c.el, valida);
    c.el.setAttribute(MARCA_IA, valida);
    c.el.style.outline = "2px solid #fbbf24";
    c.el.style.outlineOffset = "2px";
    escritas++;
  }
  return escritas;
}

/** Si ya le diste enviar a esta vacante, no se ofrece mandarla otra vez sin que tú lo pidas. */
function avisarRepetida(p: Panel, envio: Envio) {
  const cuando = new Date(envio.fecha).toLocaleDateString("es-MX", { day: "numeric", month: "long" });
  p.agregar(`<p class="error">A esta ya le diste enviar el ${esc(cuando)}. Si el sitio la aceptó, regístrala y no la mandes otra vez.</p>`);
  p.boton("Sí se envió: registrarla", () => void avisarEnvio(location.href, document.title, "manual"));
  p.boton(
    "No se envió: permitir reenviar",
    () => void leerBitacora().then((b) => chrome.storage.local.set({ [CLAVE_BITACORA]: b.filter((e) => !misma(e.url, location.href)) })).then(() => revisar(p, 0)),
    false,
  );
}

async function ofrecerEnvio(p: Panel) {
  const repetida = (await leerBitacora()).findLast((e) => misma(e.url, location.href));
  if (repetida) return avisarRepetida(p, repetida);
  if (enProceso) {
    p.agregar(`<p class="error">Ya tienes en proceso «${esc(enProceso)}» en esta empresa. Mandar otra puede perjudicarte.</p>`);
    p.boton("Siguiente vacante", () => void mensaje({ tipo: "cola-enviada" }).catch(() => undefined));
    return p.boton("Enviar de todos modos", () => void enviar(p, true), false);
  }
  const estado = await leerEstado();
  const d = decidirEnvio(document, location.hostname, estado);
  // Se agrega debajo: arriba sigue la lista de lo que falta.
  if (!d.puede) {
    void avisarTrabada(d.motivo);
    return p.agregar(`<p>Este lo envías tú. ${esc(d.motivo)}</p>`);
  }
  const hoy = `Van ${estado.enviadasHoy} de ${TOPE_DIARIO} hoy.`;
  if (conRespuestasIa() && estado.iaAprobadas < SUPERVISADAS_IA) {
    void avisarTrabada("Espera tu aprobación: lleva respuestas escritas por tu IA.");
    p.agregar(`<p class="ok">Listo para enviar. La IA escribió las respuestas en amarillo: léelas antes (${estado.iaAprobadas + 1} de ${SUPERVISADAS_IA} revisadas). ${hoy}</p>`);
    return p.boton("Aprobar y enviar", () => void enviar(p, true));
  }
  if (estado.supervisadas < SUPERVISADAS) {
    void avisarTrabada("Espera tu aprobación: de las primeras que revisas tú.");
    p.agregar(`<p class="ok">Listo para enviar. Revísalo (${estado.supervisadas + 1} de ${SUPERVISADAS} supervisadas). ${hoy}</p>`);
    return p.boton("Aprobar y enviar", () => void enviar(p, true));
  }
  if (!estado.auto) {
    p.agregar(`<p class="ok">Listo para enviar. ${hoy}</p>`);
    p.boton("Enviar", () => void enviar(p, false));
    return p.boton("Activar envío automático", () => void guardarEstado({ ...estado, auto: true }).then(() => revisar(p, 0)), false);
  }
  p.agregar(`<p class="ok">Se envía solo en ${ESPERA_MS / 1000} segundos. ${hoy}</p>`);
  cuentaRegresiva = setTimeout(() => void enviar(p, false, true), ESPERA_MS);
  p.boton("Cancelar", () => {
    clearTimeout(cuentaRegresiva);
    p.mostrar(`<p>Cancelado. Este lo envías tú.</p>`);
  });
  p.boton("Apagar el automático", () => {
    clearTimeout(cuentaRegresiva);
    void guardarEstado({ ...estado, auto: false }).then(() => revisar(p, 0));
  }, false);
}

function aArchivo(a: Archivo | undefined): File | undefined {
  if (!a) return undefined;
  const bytes = Uint8Array.from(atob(a.base64), (c) => c.charCodeAt(0));
  return new File([bytes], a.nombre, { type: a.tipo });
}

// ---------------------------------------------------------------------------------------------------------------
// Flujo

let panel: Panel | null = null;
let vigilando = false;
/** Puesto ya postulado en esta empresa, aún en proceso. */
let enProceso: string | undefined;
let ultimoEnvio = 0;
/** ¿Esta pestaña la abrió «Postular mi lista»? Entonces se llena sin esperar tu clic. */
let enCola: Promise<boolean> | undefined;
/** Cuenta regresiva del envío automático en curso. */
let cuentaRegresiva: ReturnType<typeof setTimeout> | undefined;
/** Cómo se está enviando ahora: lo pone el panel antes de su clic; si no lo puso, lo enviaste tú con el botón del sitio. */
let modoPendiente: ModoEnvio | undefined;
let trabadaAvisada = false;
/** La vacante de este formulario, si llegó por tu búsqueda. */
let vacanteActual: VacanteIa | undefined;

/**
 * En la lista automática, un formulario que no se pudo enviar solo va al correo de la noche con su motivo. Si lo estás
 * llenando tú a mano, no: ahí ya lo estás viendo.
 */
async function avisarTrabada(motivo: string) {
  if (trabadaAvisada || !(await (enCola ?? Promise.resolve(false)))) return;
  trabadaAvisada = true;
  await mensaje({ tipo: "evento", cuerpo: { tipo: "trabada", url: location.href, empresa: vacanteActual?.empresa, puesto: vacanteActual?.titulo ?? document.title, motivo } }).catch(() => undefined);
  await mensaje({ tipo: "trabada" }).catch(() => undefined);
}

function revisar(p: Panel, llenados: number) {
  clearTimeout(cuentaRegresiva);
  const faltan = verificar(document);
  const resumen = faltan.length
    ? `Te falta${faltan.length === 1 ? "" : "n"} ${faltan.length} obligatorio${faltan.length === 1 ? "" : "s"} (marcados en rojo):`
    : "Todo lo obligatorio está listo.";
  p.mostrar(`<p class="${faltan.length ? "" : "ok"}">${llenados ? `Llené ${llenados} campo${llenados === 1 ? "" : "s"}. ` : ""}${resumen}</p>`);
  p.faltantes(faltan);
  p.boton("Volver a revisar", () => revisar(p, 0), false);
  void ofrecerEnvio(p);
}

async function llenar(p: Panel) {
  p.mostrar(`<p>Preparando tus datos…</p>`);
  try {
    const r = await mensaje<Respuesta>({ tipo: "datos", url: location.href });
    enProceso = r.enProceso;
    vacanteActual = r.vacante;
    const res = llenarFormulario(document, r.datos, { cv: aArchivo(r.archivos.cv), carta: aArchivo(r.archivos.carta) });
    const sugeridos = await elegirSugerencias(document, r.datos);
    const listas = await elegirListas(document, r.datos);
    const ia = await responderAbiertas(p, r);
    revisar(p, res.filter((x) => x.estado === "llenado").length + sugeridos + listas + ia);
    if (ia) p.anteponer(`<p>Tu IA escribió ${ia} respuesta${ia === 1 ? "" : "s"} (en amarillo). Revísala${ia === 1 ? "" : "s"}: si cambias algo, lo aprendo.</p>`);
    const cv = res.find((x) => x.campo === "cv");
    if (cv?.estado === "llenado") p.anteponer(`<p>Adjunté ${r.vacante ? "tu CV a medida" : "tu CV"}: ${esc(r.archivos.cv?.nombre ?? "")}. No subas otro.</p>`);
    else if (cv?.estado === "ya-tenia") p.anteponer(`<p class="error">El CV ya tenía un archivo y no lo cambié. Revisa que sea el que quieres.</p>`);
    if (r.vacante) p.anteponer(`<p>Para <strong>${esc(r.vacante.titulo)}</strong> en ${esc(r.vacante.empresa)}.</p>`);
    vigilarEnvio(p);
  } catch (e) {
    p.mostrar(`<p class="error">${esc(e instanceof Error ? e.message : "No se pudo llenar.")}</p>`);
    p.boton("Intentar de nuevo", () => void llenar(p));
  }
}

interface Pendiente {
  url: string;
  titulo?: string;
  t: number;
  modo?: ModoEnvio;
  ia?: boolean;
}

/**
 * `titulo`: el del formulario al enviar (el de la página de confirmación suele ser un «Thank you» genérico).
 * `modo` e `ia` van al correo de la noche: cómo salió y si llevaba respuestas de tu IA.
 */
async function avisarEnvio(url: string, titulo: string, modo: ModoEnvio = "manual", ia = false) {
  sessionStorage.removeItem(PENDIENTE);
  try {
    const r = await mensaje<{ registrada: boolean; empresa: string; puesto: string }>({ tipo: "evento", cuerpo: { tipo: "enviada", url, titulo, modo, ia } });
    panel ??= new Panel();
    panel.mostrar(`<p class="ok">${r.registrada ? `Registrada en tu tracker: ${esc(r.puesto)} en ${esc(r.empresa)}.` : "Esta postulación ya estaba registrada."}</p>`);
    await ofrecerSiguiente(panel);
  } catch {
    // Si la app no responde, se registra a mano con «Ya la envié» en Hoy.
  }
}

/** Con el automático encendido la lista avanza sola; si no, tú decides cuándo, para alcanzar a ver la confirmación. */
async function ofrecerSiguiente(p: Panel) {
  const quedan = await mensaje<number>({ tipo: "quedan" }).catch(() => 0);
  if (!quedan) return p.boton("Volver a mi lista", () => void mensaje({ tipo: "ir-a-mi-lista" }).catch(() => undefined));
  const avanzar = () => void mensaje({ tipo: "cola-enviada" }).catch(() => undefined);
  if ((await leerEstado()).auto) return avanzar();
  p.boton(`Siguiente vacante (${quedan})`, avanzar);
}

/** Cuando presionas «Enviar»: aprende tus respuestas y espera la confirmación del ATS para registrar la postulación. */
function vigilarEnvio(p: Panel) {
  if (vigilando) return;
  vigilando = true;
  const alEnviar = () => {
    if (Date.now() - ultimoEnvio < 3000) return; // el clic y el submit llegan juntos
    ultimoEnvio = Date.now();
    const items = capturarRespuestas(document);
    if (items.length) void mensaje({ tipo: "evento", cuerpo: { tipo: "aprendizaje", items } }).catch(() => undefined);
    const url = location.href;
    const titulo = document.title;
    const modo = modoPendiente ?? "manual";
    const ia = conRespuestasIa();
    modoPendiente = undefined;
    sessionStorage.setItem(PENDIENTE, JSON.stringify({ url, titulo, t: Date.now(), modo, ia } satisfies Pendiente));
    let intentos = 0;
    const reloj = setInterval(() => {
      if (parecePostulacionEnviada(location.href, document.body?.innerText ?? "")) {
        clearInterval(reloj);
        void avisarEnvio(url, titulo, modo, ia);
      } else if (++intentos > 30) {
        clearInterval(reloj);
        p.mostrar(`<p class="error">El sitio no confirmó el envío. Revisa el formulario: puede pedir captcha o algún dato.</p>`);
      }
    }, 1000);
    p.mostrar(`<p>Enviando… en cuanto el sitio confirme, la registramos en tu tracker.</p>`);
  };
  document.addEventListener("submit", alEnviar, true);
  document.addEventListener(
    "click",
    (e) => {
      const b = (e.target as HTMLElement | null)?.closest("button, input[type='submit']") as HTMLElement | null;
      if (!b || b.closest("#empleatech-panel")) return;
      const etiqueta = (b.textContent || (b as HTMLInputElement).value || "").trim();
      if (b.getAttribute("type") === "submit" || /^(submit|send|apply|enviar|postular|aplicar)\b/i.test(etiqueta)) alEnviar();
    },
    true,
  );
}

function iniciar() {
  // Si llegamos a la página de confirmación después de enviar, registrar la postulación.
  const pendiente = sessionStorage.getItem(PENDIENTE);
  if (pendiente) {
    try {
      const { url, titulo, t, modo, ia } = JSON.parse(pendiente) as Pendiente;
      if (Date.now() - t < 5 * 60_000 && parecePostulacionEnviada(location.href, document.body?.innerText ?? "")) {
        void avisarEnvio(url, titulo ?? document.title, modo, ia);
        return;
      }
    } catch {
      sessionStorage.removeItem(PENDIENTE);
    }
  }
  if (panel || escanear(document).length < MIN_CAMPOS) return;
  ofrecer();
}

function ofrecer() {
  panel = new Panel();
  const p = panel;
  p.mostrar(`<p>Llenamos este formulario con tu perfil, tu CV y tu carta para esta vacante. Si está completo, se puede enviar desde aquí.</p>`);
  p.boton("Llenar con EmpleaTech", () => void llenar(p));
  enCola ??= mensaje<boolean>({ tipo: "en-cola" }).catch(() => false);
  void enCola.then((si) => {
    if (si) void llenar(p);
  });
}

/** Clic en el icono de la extensión: ofrece llenar aquí, aunque el panel se haya cerrado o el formulario sea corto. */
function activar() {
  if (panel?.visible) return;
  if (escanear(document).length) return ofrecer();
  // En los marcos sin campos no se dice nada; el aviso sale una sola vez, en la página principal.
  if (window.top !== window) return;
  panel = new Panel();
  panel.mostrar(`<p>No veo campos en esta página. Abre el formulario de postulación y vuelve a hacer clic en el icono.</p>`);
  panel.boton("Buscar otra vez", () => {
    panel?.cerrar();
    activar();
  });
}

/** En la lista automática, una página sin formulario (vacante cerrada) no debe dejarte sin salida. */
async function vigilarSinFormulario() {
  const url = location.href;
  if (!(await mensaje<boolean>({ tipo: "en-cola" }).catch(() => false))) return;
  setTimeout(() => {
    if (panel) return;
    panel = new Panel();
    panel.mostrar(`<p class="error">No encuentro el formulario. La vacante pudo haber cerrado.</p>`);
    const seguir = () => void mensaje({ tipo: "cola-enviada" }).catch(() => undefined);
    panel.boton("Quitarla de mi lista y seguir", () => void mensaje({ tipo: "evento", cuerpo: { tipo: "cerrada", url } }).catch(() => undefined).then(seguir));
    panel.boton("Solo seguir", seguir, false);
  }, 10_000);
}

function arrancar() {
  iniciar();
  if (window.top === window) void vigilarSinFormulario();
  if (panel) return;
  // Muchos formularios se dibujan tarde (al pulsar «Apply», minutos después): se sigue esperando, revisando a ratos.
  let espera: ReturnType<typeof setTimeout> | undefined;
  const obs = new MutationObserver(() => {
    espera ??= setTimeout(() => {
      espera = undefined;
      if (!panel) iniciar();
      if (panel) obs.disconnect();
    }, 400);
  });
  obs.observe(document.documentElement, { childList: true, subtree: true });
}

// El clic en el icono vuelve a inyectar este archivo donde quizá ya corre: arrancar una sola vez.
const global = globalThis as typeof globalThis & { empleatechActivar?: () => void };
if (!global.empleatechActivar) {
  global.empleatechActivar = activar;
  arrancar();
}
