/**
 * Service worker de la extensión: el único que habla con tu instalación de EmpleaTech. Las páginas de los ATS nunca
 * ven tu perfil completo; solo reciben lo que la extensión escribe en sus campos.
 */
import { CLAVE_BITACORA, CLAVE_ENVIO, estadoDeHoy, TOPE_DIARIO, urlDelFormulario, type EstadoEnvio } from "@/core/autollenado/envioAuto";
import { sinExtension } from "@/core/autollenado/cobertura";
import { esSensible } from "@/core/perfil/sensibles";
import { carpetaDelDia, esCvViejo, nombreSeguroDocx } from "@/core/documentos/carpetaCv";
import { baseDeLaApp, tokenDeLaApp } from "./config";

async function pedir(ruta: string, init?: RequestInit): Promise<unknown> {
  const token = await tokenDeLaApp();
  const res = await fetch(`${await baseDeLaApp()}${ruta}`, {
    ...init,
    headers: { "Content-Type": "application/json", "x-empleatech": "extension", ...(token ? { Authorization: `Bearer ${token}` } : {}), ...init?.headers },
  });
  const body = (await res.json().catch(() => null)) as { error?: string } | null;
  if (res.status === 401) throw new Error("Falta conectar la extensión: en tu EmpleaTech abre Mi CV → Autollenado y pulsa «Conectar la extensión».");
  if (!res.ok) throw new Error(body?.error ?? `EmpleaTech respondió ${res.status}`);
  return body;
}

type Mensaje =
  | { tipo: "datos"; url: string }
  | { tipo: "evento"; cuerpo: Record<string, unknown> }
  | { tipo: "conectar"; token?: string }
  | { tipo: "postular-lista"; urls?: unknown }
  | { tipo: "en-cola" }
  | { tipo: "cola-enviada" }
  | { tipo: "trabada" }
  | { tipo: "quedan" }
  | { tipo: "ir-a-mi-lista" }
  | { tipo: "modo"; auto?: boolean }
  | { tipo: "redactar"; sistema?: unknown; usuario?: unknown }
  | { tipo: "guardar-cv"; nombre?: unknown; base64?: unknown };

/** Ollama en tu computadora. Para aceptar a la extensión necesita OLLAMA_ORIGINS con su origen chrome-extension://. */
const OLLAMA = "http://127.0.0.1:11434";
const MODELO_IA = "llama3.1:8b";
/** En un procesador sin tarjeta de video una respuesta tarda unos 20 s; más de 3 min es que algo se trabó. */
const ESPERA_IA_MS = 180_000;

/** Pide una respuesta a la IA local. Nada sale de tu computadora: Ollama corre en ella. */
async function redactar(sistema: unknown, usuario: unknown): Promise<string> {
  if (typeof sistema !== "string" || typeof usuario !== "string" || usuario.length > 20_000) throw new Error("Pedido inválido.");
  const { modeloIa } = await chrome.storage.local.get("modeloIa");
  const corte = new AbortController();
  const reloj = setTimeout(() => corte.abort(), ESPERA_IA_MS);
  try {
    const res = await fetch(`${OLLAMA}/api/generate`, {
      method: "POST",
      signal: corte.signal,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model: typeof modeloIa === "string" && modeloIa ? modeloIa : MODELO_IA, system: sistema, prompt: usuario, stream: false, options: { temperature: 0.3, num_predict: 320 } }),
    });
    if (res.status === 403) throw new Error("Ollama no acepta a la extensión: falta OLLAMA_ORIGINS.");
    if (!res.ok) throw new Error(`Ollama respondió ${res.status}.`);
    const cuerpo = (await res.json()) as { response?: unknown };
    return typeof cuerpo.response === "string" ? cuerpo.response : "";
  } finally {
    clearTimeout(reloj);
  }
}

/** Páginas desde las que se acepta la conexión de un clic: tu EmpleaTech en internet o en tu computadora. */
const APPS = /^(https:\/\/empleatech\.site|http:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?)$/;

const TIPO_DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
/** ~5 MB de archivo: un CV nunca pesa eso; más es un error o un abuso. */
const MAX_BASE64 = 7_000_000;

/** Espera a que Chrome termine de escribir la descarga y devuelve su ruta completa. */
async function rutaFinal(id: number): Promise<string> {
  for (let i = 0; i < 50; i++) {
    const [d] = await chrome.downloads.search({ id });
    if (d?.state === "complete") return d.filename;
    if (!d || d.state === "interrupted") throw new Error(`Chrome no pudo guardar el CV${d?.error ? ` (${d.error})` : ""}.`);
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error("Chrome tardó demasiado en guardar el CV.");
}

/**
 * Regla de los CV: hoy van a Descargas\CV<mes>-<día>\ y solo se guardan los de hoy y ayer. Se borran únicamente
 * archivos que descargó esta extensión dentro de una carpeta CV<mes>-<día> vieja; nada más de tus Descargas.
 * (Chrome puede borrar archivos, no carpetas: la carpeta vieja queda vacía.)
 */
async function guardarCv(nombre: unknown, base64: unknown): Promise<{ ruta: string; borrados: number }> {
  if (typeof base64 !== "string" || !base64 || base64.length > MAX_BASE64 || !/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) throw new Error("El CV llegó vacío o dañado.");
  const hoy = new Date();
  const id = await chrome.downloads.download({
    url: `data:${TIPO_DOCX};base64,${base64}`,
    filename: `${carpetaDelDia(hoy)}/${nombreSeguroDocx(nombre)}`,
    conflictAction: "overwrite",
    saveAs: false,
  });
  const ruta = await rutaFinal(id);
  let borrados = 0;
  const viejos = await chrome.downloads.search({ filenameRegex: "[\\\\/]CV\\d{2}-\\d{2}[\\\\/][^\\\\/]+$", exists: true });
  for (const d of viejos) {
    if (d.byExtensionId !== chrome.runtime.id || !esCvViejo(d.filename, hoy)) continue;
    try {
      await chrome.downloads.removeFile(d.id);
      await chrome.downloads.erase({ id: d.id });
      borrados++;
    } catch {
      // Si ya no existe o está abierto en Word, se intenta la próxima vez.
    }
  }
  return { ruta, borrados };
}

/**
 * La lista del día se recorre de una en una: la siguiente se abre al enviar la actual o al cerrar su pestaña.
 * `enFondo`: la abrió el arranque diario, no tú. Sus pestañas no te quitan la que estás usando, y una que se traba se
 * queda abierta para ti mientras la lista sigue con la siguiente.
 */
interface ColaDeEnvio {
  urls: string[];
  pestana?: number;
  enFondo?: boolean;
}

const leerCola = async () => ((await chrome.storage.session.get("cola")).cola ?? { urls: [] }) as ColaDeEnvio;

async function abrirSiguiente(urls: string[], enFondo = false) {
  const [url, ...resto] = urls;
  const pestana = url ? (await chrome.tabs.create({ url, active: !enFondo })).id : undefined;
  await chrome.storage.session.set({ cola: { urls: resto, pestana, enFondo } });
}

async function avanzarSi(tabId: number | undefined, soloEnFondo = false) {
  const cola = await leerCola();
  if (tabId === undefined || cola.pestana !== tabId || (soloEnFondo && !cola.enFondo)) return;
  await abrirSiguiente(cola.urls, cola.enFondo);
}

chrome.tabs.onRemoved.addListener((tabId) => void avanzarSi(tabId));

/**
 * Arranque diario: con el envío automático encendido, tu lista de hoy se abre sola una vez al día, a partir de las
 * 9:00, en cuanto Chrome esté abierto. Lo que pase queda en el correo de la noche.
 */
const ARRANQUE = "arranque-diario";
const HORA_ARRANQUE = 9;

async function arrancarSiToca(ahora = new Date()) {
  if (ahora.getHours() < HORA_ARRANQUE) return;
  const guardado = await chrome.storage.local.get([CLAVE_ENVIO, "ultimoArranque"]);
  const estado = estadoDeHoy(guardado[CLAVE_ENVIO] as Partial<EstadoEnvio> | undefined, ahora);
  if (!estado.auto || guardado.ultimoArranque === estado.dia || estado.enviadasHoy >= TOPE_DIARIO) return;
  // Si ya estás recorriendo una lista, no se abre otra encima.
  if ((await leerCola()).pestana !== undefined) return;
  await chrome.storage.local.set({ ultimoArranque: estado.dia });
  const { urls } = (await pedir("/api/autollenado?lista=hoy")) as { urls: unknown[] };
  const formularios = urls.flatMap((u) => (typeof u === "string" ? (urlDelFormulario(u) ?? []) : [])).slice(0, TOPE_DIARIO - estado.enviadasHoy);
  if (formularios.length) await abrirSiguiente(formularios, true);
}

void chrome.alarms.get(ARRANQUE).then(async (a) => {
  if (!a) await chrome.alarms.create(ARRANQUE, { delayInMinutes: 1, periodInMinutes: 30 });
});
chrome.alarms.onAlarm.addListener((a) => {
  if (a.name === ARRANQUE) void arrancarSiToca().catch(() => undefined);
});
chrome.runtime.onStartup.addListener(() => void arrancarSiToca().catch(() => undefined));

/**
 * Clic en el icono: activa el autollenado en cualquier sitio. `activeTab` da acceso solo a esa pestaña y solo por tu
 * clic; no pide permiso permanente sobre todas las páginas.
 */
async function activarEn(tabId: number) {
  const target = { tabId, allFrames: true };
  await chrome.scripting.executeScript({ target, files: ["contenido.js"] });
  await chrome.scripting.executeScript({ target, func: () => (globalThis as { empleatechActivar?: () => void }).empleatechActivar?.() });
}

/** Al actualizarse: quita del registro local las respuestas sensibles que guardaron versiones anteriores. */
chrome.runtime.onInstalled.addListener(() => {
  void chrome.storage.local.get(CLAVE_BITACORA).then(async (g) => {
    const registros = g[CLAVE_BITACORA] as { respuestas?: { etiqueta?: string; valor?: string }[] }[] | undefined;
    if (!Array.isArray(registros)) return;
    const limpios = registros.map((r) => ({ ...r, respuestas: (r.respuestas ?? []).filter((x) => !esSensible(x.etiqueta ?? "", x.valor ?? "")) }));
    await chrome.storage.local.set({ [CLAVE_BITACORA]: limpios });
  });
});

chrome.action.onClicked.addListener((tab) => {
  // En páginas de Chrome (ajustes, la tienda) no se puede inyectar nada: no hay qué llenar.
  if (tab.id === undefined) return;
  // En Upwork, Workana y Freelancer.com no se toca la página: se abre la app para armar la propuesta y copiarla.
  if (sinExtension(tab.url)) return void baseDeLaApp().then((base) => chrome.tabs.create({ url: `${base}/freelance` }));
  void activarEn(tab.id).catch(() => undefined);
});

chrome.runtime.onMessage.addListener((msg: Mensaje, remitente, responder) => {
  // Solo nuestros propios scripts de contenido; nunca otra extensión.
  if (remitente.id !== chrome.runtime.id) return false;
  if (msg.tipo === "conectar") {
    // La dirección sale de la página que pidió conectar (lo dice Chrome, no la página): nadie puede apuntarla a otro lado.
    const base = remitente.origin ?? (remitente.url ? new URL(remitente.url).origin : "");
    if (!APPS.test(base)) {
      responder({ ok: false, error: "Esa página no es tu EmpleaTech." });
      return false;
    }
    void chrome.storage.local.set({ base, token: msg.token?.trim() ?? "" }).then(() => responder({ ok: true, base }));
    return true;
  }
  if (msg.tipo === "guardar-cv") {
    // Igual que «conectar»: solo tu EmpleaTech puede pedir que se guarde un archivo en tus Descargas.
    const origen = remitente.origin ?? (remitente.url ? new URL(remitente.url).origin : "");
    if (!APPS.test(origen)) {
      responder({ ok: false, error: "Esa página no es tu EmpleaTech." });
      return false;
    }
    guardarCv(msg.nombre, msg.base64)
      .then((r) => responder({ ok: true, ...r }))
      .catch((e: unknown) => responder({ ok: false, error: e instanceof Error ? e.message : "No se pudo guardar el CV." }));
    return true;
  }
  if (msg.tipo === "postular-lista") {
    const origen = remitente.origin ?? (remitente.url ? new URL(remitente.url).origin : "");
    const urls = Array.isArray(msg.urls) ? msg.urls.flatMap((u) => (typeof u === "string" ? (urlDelFormulario(u) ?? []) : [])).slice(0, TOPE_DIARIO) : [];
    if (!APPS.test(origen) || !urls.length) {
      responder({ ok: false, error: "No hay formularios de Greenhouse, Lever o Ashby en tu lista." });
      return false;
    }
    void abrirSiguiente(urls).then(() => responder({ ok: true, total: urls.length }));
    return true;
  }
  if (msg.tipo === "en-cola") {
    void leerCola().then((c) => responder({ ok: true, datos: c.pestana !== undefined && c.pestana === remitente.tab?.id }));
    return true;
  }
  if (msg.tipo === "cola-enviada") {
    void avanzarSi(remitente.tab?.id).then(() => responder({ ok: true }));
    return true;
  }
  if (msg.tipo === "trabada") {
    // Solo en la lista del arranque diario: la trabada se queda abierta para ti y la lista sigue.
    void avanzarSi(remitente.tab?.id, true).then(() => responder({ ok: true }));
    return true;
  }
  if (msg.tipo === "quedan") {
    void leerCola().then((c) => responder({ ok: true, datos: c.pestana !== undefined && c.pestana === remitente.tab?.id ? c.urls.length : 0 }));
    return true;
  }
  if (msg.tipo === "redactar") {
    redactar(msg.sistema, msg.usuario)
      .then((texto) => responder({ ok: true, datos: texto }))
      .catch((e: unknown) => responder({ ok: false, error: e instanceof Error ? e.message : "La IA local no respondió." }));
    return true;
  }
  if (msg.tipo === "ir-a-mi-lista") {
    // En la misma pestaña: la postulación de esa ya terminó.
    void baseDeLaApp()
      .then((base) => (remitente.tab?.id === undefined ? undefined : chrome.tabs.update(remitente.tab.id, { url: `${base}/hoy` })))
      .then(() => responder({ ok: true }));
    return true;
  }
  if (msg.tipo === "modo") {
    // Elegir el modo desde la app: solo tu EmpleaTech puede leerlo o cambiarlo (igual que «conectar» y «guardar-cv»).
    const origen = remitente.origin ?? (remitente.url ? new URL(remitente.url).origin : "");
    if (!APPS.test(origen)) {
      responder({ ok: false, error: "Esa página no es tu EmpleaTech." });
      return false;
    }
    void (async () => {
      const guardado = await chrome.storage.local.get(CLAVE_ENVIO);
      const estado = estadoDeHoy(guardado[CLAVE_ENVIO] as Partial<EstadoEnvio> | undefined);
      // auto undefined: solo leer. Con un booleano, se guarda (el resto del estado del día se conserva).
      if (typeof msg.auto === "boolean" && msg.auto !== estado.auto) {
        await chrome.storage.local.set({ [CLAVE_ENVIO]: { ...estado, auto: msg.auto } });
        estado.auto = msg.auto;
      }
      responder({ ok: true, datos: { auto: estado.auto, supervisadas: estado.supervisadas } });
    })();
    return true;
  }
  const tarea = msg.tipo === "datos" ? pedir(`/api/autollenado?url=${encodeURIComponent(msg.url)}`) : pedir("/api/autollenado", { method: "POST", body: JSON.stringify(msg.cuerpo) });
  tarea
    .then((datos) => responder({ ok: true, datos }))
    .catch((e: unknown) => {
      const mensaje = e instanceof Error ? e.message : "Error desconocido";
      responder({ ok: false, error: /Failed to fetch|NetworkError/i.test(mensaje) ? "No pudimos hablar con tu EmpleaTech. Revisa tu conexión a internet (o, si la usas en tu computadora, que esté abierta)." : mensaje });
    });
  return true; // respuesta asíncrona
});
