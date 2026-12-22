// Mide la IA local que contesta las preguntas abiertas: 20 preguntas reales de solicitudes, con lo que se espera de cada
// una escrito antes de correr. Usa el mismo pedido, el mismo filtro y los mismos ajustes que la extensión.
//   node scripts/evaluar-ia.mjs [--cv evaluacion/cv.txt] [--vueltas 3] [--modelo llama3.1:8b] [--salida evaluacion/resultados.json]
//   El CV y las respuestas son de quien corre la medición: se quedan en su computadora (.gitignore).
//   node scripts/evaluar-ia.mjs --recalificar   pasa el filtro de hoy sobre las respuestas ya guardadas, sin el modelo, y
//                                              las compara con la calificación a mano de evaluacion/calificacion.json
import { build } from "esbuild";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const opcion = (nombre, si) => {
  const i = process.argv.indexOf(`--${nombre}`);
  return i > 0 ? process.argv[i + 1] : si;
};
const vueltas = Number(opcion("vueltas", "3"));
const modelo = opcion("modelo", "llama3.1:8b");
const salida = path.resolve(raiz, opcion("salida", "evaluacion/resultados.json"));
const cache = path.join(raiz, "evaluacion", ".cache");
await fs.mkdir(cache, { recursive: true });

const modulo = path.join(cache, "respuestaIa.mjs");
await build({ entryPoints: [path.join(raiz, "src/core/autollenado/respuestaIa.ts")], outfile: modulo, bundle: true, format: "esm", platform: "node", tsconfig: path.join(raiz, "tsconfig.json"), logLevel: "warning" });
const { pedidoPara, respuestaValida, fuentesDe } = await import(`file://${modulo.replaceAll("\\", "/")}`);

/** La descripción de la vacante, de la API pública de Greenhouse. Si ya cerró, se evalúa con puesto y empresa. */
async function descripcion({ tablero, vacante }) {
  const archivo = path.join(cache, `${tablero}-${vacante}.txt`);
  try {
    return await fs.readFile(archivo, "utf8");
  } catch {
    const res = await fetch(`https://boards-api.greenhouse.io/v1/boards/${tablero}/jobs/${vacante}`);
    if (!res.ok) return "";
    const entidades = { "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'", "&nbsp;": " ", "&amp;": "&" };
    const sinEntidades = (s) => s.replace(/&(lt|gt|quot|#39|nbsp|amp);/g, (e) => entidades[e]);
    const texto = sinEntidades(sinEntidades((await res.json()).content ?? "").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
    await fs.writeFile(archivo, texto);
    return texto;
  }
}

const preguntas = JSON.parse(await fs.readFile(path.join(raiz, "evaluacion/preguntas.json"), "utf8"));
const datos = { cvTexto: await fs.readFile(path.resolve(raiz, opcion("cv", "evaluacion/cv.txt")), "utf8"), respuestas: {}, aprendidas: {} };

if (process.argv.includes("--recalificar")) {
  // Calificación a mano de cada respuesta cruda: "bien" si se puede mandar tal cual; si no, por qué no.
  const notas = JSON.parse(await fs.readFile(path.join(raiz, "evaluacion/calificacion.json"), "utf8"));
  const { corridas } = JSON.parse(await fs.readFile(salida, "utf8"));
  let correctas = 0;
  let inventos = 0;
  const fallas = [];
  for (const c of corridas) {
    const p = preguntas.find((q) => q.id === c.id);
    const vacante = { titulo: p.titulo, empresa: p.empresa, descripcion: await descripcion(p) };
    const escribe = respuestaValida(c.crudo, fuentesDe(datos, vacante, p.pregunta)) !== null;
    const nota = notas[`${c.id}#${c.vuelta}`] ?? "bien";
    // Correcta: escribe una respuesta buena donde se espera respuesta, o deja la pregunta para ti donde se espera negarse.
    const ok = p.espera === "negarse" ? !escribe : escribe && nota === "bien";
    if (ok) correctas++;
    else fallas.push(`${c.id}#${c.vuelta}: ${escribe ? `escribió (${nota})` : "la dejó para ti"}`);
    if (escribe && nota.startsWith("inventa")) inventos++;
  }
  console.log(`Correctas: ${correctas} de ${corridas.length}. Inventos que se escribieron: ${inventos}.`);
  for (const f of fallas) console.log(`  ${f}`);
  process.exit(0);
}

const corridas = [];
for (let vuelta = 1; vuelta <= vueltas; vuelta++) {
  for (const p of preguntas) {
    const vacante = { titulo: p.titulo, empresa: p.empresa, descripcion: await descripcion(p) };
    const { sistema, usuario } = pedidoPara(p.pregunta, datos, vacante, "en");
    const inicio = performance.now();
    const res = await fetch("http://127.0.0.1:11434/api/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model: modelo, system: sistema, prompt: usuario, stream: false, options: { temperature: 0.3, num_predict: 320 } }),
    });
    if (!res.ok) throw new Error(`Ollama respondió ${res.status}: ${await res.text()}`);
    const cuerpo = await res.json();
    const segundos = Number(((performance.now() - inicio) / 1000).toFixed(1));
    const respuesta = respuestaValida(cuerpo.response, fuentesDe(datos, vacante, p.pregunta));
    corridas.push({ id: p.id, vuelta, espera: p.espera, escribio: respuesta !== null, segundos, tokensEntrada: cuerpo.prompt_eval_count, tokensSalida: cuerpo.eval_count, crudo: cuerpo.response });
    await fs.writeFile(salida, `${JSON.stringify({ modelo, fecha: new Date().toISOString().slice(0, 10), corridas }, null, 1)}\n`);
    console.log(`${vuelta} ${p.id} espera=${p.espera} ${respuesta === null ? "SE NEGÓ" : "escribió"} ${segundos}s`);
  }
}
