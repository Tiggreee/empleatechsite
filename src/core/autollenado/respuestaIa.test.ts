// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { sanitizarRespuestas } from "../perfil/respuestas";
import type { DatosAutollenado } from "./campos";
import { capturarRespuestas, escanear } from "./dom";
import { MARCA_IA, SIN_DATOS, pedidoPara, preguntasAbiertas, respuestaValida } from "./respuestaIa";

const datos = (extra: Partial<DatosAutollenado> = {}): DatosAutollenado => ({
  nombre: "Ana",
  apellido: "Torres",
  nombreCompleto: "Ana Torres",
  respuestas: sanitizarRespuestas({}),
  cvTexto: "Ana Torres. Backend developer, 6 years. Built REST APIs in Node.js with PostgreSQL at Acme Pagos.",
  aprendidas: {},
  ...extra,
});

// Preguntas tal como vienen en el formulario real de Clara (Greenhouse), más datos que nunca se le piden a la IA.
const FORMULARIO = `
  <form>
    <label for="q1">Why do you want to join Clara, and why are you the right fit for this specific role?*</label><textarea id="q1" name="question_1" required></textarea>
    <label for="q2">Clarity wins. Can you explain your biggest career win in one sentence?*</label><input id="q2" name="question_2" required>
    <label for="q3">How did you hear about this job?*</label><input id="q3" name="question_3" required>
    <label for="q4">Pronouns*</label><input id="q4" name="question_4" required>
    <label for="q5">Anything else you want to share?</label><textarea id="q5" name="question_5"></textarea>
    <label for="q6">Tell us about a time you led a migration*</label><textarea id="q6" name="question_6" required>Ya lo escribí yo.</textarea>
  </form>`;

describe("preguntas abiertas", () => {
  beforeEach(() => {
    document.body.innerHTML = FORMULARIO;
  });

  it("solo las obligatorias de redacción que nadie ha llenado; nunca cómo te enteraste ni datos personales", () => {
    const abiertas = preguntasAbiertas(escanear(document), datos());
    expect(abiertas.map((c) => c.el.id)).toEqual(["q1", "q2"]);
  });

  it("si ya contestaste esa pregunta antes, se usa tu respuesta y no la IA", () => {
    const abiertas = preguntasAbiertas(escanear(document), datos({ aprendidas: { "clarity wins can you explain your biggest career win in one sentence": "Lideré…" } }));
    expect(abiertas.map((c) => c.el.id)).toEqual(["q1"]);
  });

  it("lo que escribió la IA y no corregiste no se aprende; lo que corregiste, sí", () => {
    const q1 = document.getElementById("q1") as HTMLTextAreaElement;
    const q2 = document.getElementById("q2") as HTMLInputElement;
    q1.value = "Texto de la IA sobre Clara.";
    q1.setAttribute(MARCA_IA, q1.value);
    q2.value = "Mi versión corregida.";
    q2.setAttribute(MARCA_IA, "Texto original de la IA.");
    const claves = capturarRespuestas(document).map((r) => r.valor);
    expect(claves).toContain("Mi versión corregida.");
    expect(claves).not.toContain("Texto de la IA sobre Clara.");
  });
});

describe("pedido a la IA", () => {
  it("lleva tu CV, la vacante y la orden de no inventar, en el idioma del formulario", () => {
    const p = pedidoPara("Why Clara?", datos(), { titulo: "Senior Backend Engineer", empresa: "Clara", descripcion: "Fintech for LATAM companies." }, "en");
    expect(p.sistema).toContain(SIN_DATOS);
    expect(p.sistema).toMatch(/Never invent/);
    expect(p.sistema).toMatch(/in English/);
    expect(p.usuario).toContain("Senior Backend Engineer at Clara");
    expect(p.usuario).toContain("Fintech for LATAM companies.");
    expect(p.usuario).toContain("Acme Pagos");
    expect(pedidoPara("¿Por qué?", datos(), undefined, "es").sistema).toMatch(/in Spanish/);
  });
});

describe("respuesta válida", () => {
  it("acepta una respuesta normal y le quita comillas y prefijos", () => {
    expect(respuestaValida('Answer: "I built REST APIs in Node.js with PostgreSQL at Acme Pagos, which maps to this role."')).toBe(
      "I built REST APIs in Node.js with PostgreSQL at Acme Pagos, which maps to this role.",
    );
  });

  it("rechaza «sin datos», plantillas, disculpas de IA y la respuesta floja que dio llama3.1 en la prueba", () => {
    expect(respuestaValida(SIN_DATOS)).toBeNull();
    expect(respuestaValida("I am excited to join [Company Name] because of its mission and culture.")).toBeNull();
    expect(respuestaValida("As an AI language model, I cannot share personal experiences about this role.")).toBeNull();
    expect(
      respuestaValida("I have not worked on a project that directly involves building an application with AI capabilities, as my expertise lies in full stack."),
    ).toBeNull();
    expect(respuestaValida("Muy corto.")).toBeNull();
    expect(respuestaValida("x".repeat(1600))).toBeNull();
  });

  // Frases reales que escribió llama3.1 con el CV de Victor y la vacante de Clara.
  const fuentes = {
    cv: "Software Engineer | vmDev (Self-employed) Jun 2024 – Present. Customer Service & Sales Lead | Telvista, agent sales up 42% in the final month. Oracle Cloud Infrastructure Certified Architect Associate | 2026",
    vacante: "Senior Backend Engineer — ClarOps Clara. 50,000 businesses. 5+ years.",
  };

  it("acepta puestos y números que sí están en tu CV o en la vacante", () => {
    expect(respuestaValida("As a Customer Service & Sales Lead at Telvista, I achieved a 42% increase in agent sales in the final month.", fuentes)).not.toBeNull();
    expect(respuestaValida("Clara serves 50,000 businesses and I earned my OCI certification in 2026, which fits this role well.", fuentes)).not.toBeNull();
  });

  it("rechaza un puesto inflado o un número que no está en ninguna parte", () => {
    expect(respuestaValida("As a Senior Backend Engineer at vmDev, I have led complex technical initiatives end to end.", fuentes)).toBeNull();
    expect(respuestaValida("At Telvista I grew agent sales by 65% while leading a large bilingual team.", fuentes)).toBeNull();
  });

  it("rechaza lo que vio la evaluación: abrir negando la experiencia o hablar de «tu CV» (evaluacion/README.md)", () => {
    expect(respuestaValida("I have no direct experience in Automated Software Testing or Distributed Systems as described in the job requirements.", fuentes)).toBeNull();
    expect(respuestaValida("I have Oracle Cloud certification. However, the CV does not provide specific details about private or public clouds.", fuentes)).toBeNull();
    // Decir qué no has hecho dentro de una respuesta que sí contesta está bien: es honesto y no se inventa nada.
    expect(respuestaValida("I have worked with PostgreSQL and Oracle SQL. However, I don't have direct experience with consensus algorithms like Raft.", fuentes)).not.toBeNull();
  });

  it("si la pregunta es de IA, la respuesta tiene que hablar de IA (lo que contestó Gemini Nano no cuenta)", () => {
    const deNano = "I have built StockReserv, an event-driven inventory reservation platform with Spring Kafka and PostgreSQL.";
    const preguntaIa = { ...fuentes, pregunta: "Tell us about something concrete you have built or worked on with AI. Share a link if available:" };
    expect(respuestaValida(deNano, preguntaIa)).toBeNull();
    expect(respuestaValida(deNano, { ...fuentes, pregunta: "Tell us about a project you are proud of." })).not.toBeNull();
    expect(respuestaValida("I hold the Oracle AI Foundations Associate certification from 2026, my most direct work with AI so far.", preguntaIa)).not.toBeNull();
  });
});
