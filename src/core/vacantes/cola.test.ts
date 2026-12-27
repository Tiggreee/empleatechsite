import { describe, expect, it } from "vitest";
import { RESPUESTAS_VACIAS } from "../perfil/respuestas";
import { crear, marcarPostulada, SELLO_ITEMS } from "../seguimiento/seguimiento";
import { puntuar, type VacantePuntuada } from "./busqueda";
import { armarCola, enviadasHoy, motivoPrincipal } from "./cola";
import { crearVacante, type Ats, type FuenteId } from "./vacante";

const HOY = new Date(2026, 8, 28, 12, 0, 0);
const CV = "Backend con Node.js, PostgreSQL y Docker.";

function vp(id: string, fuente: FuenteId, descripcion = "Requisitos: Node.js, PostgreSQL y Docker.", ats?: Ats): VacantePuntuada {
  const deTablero = fuente === "greenhouse" || fuente === "lever" || fuente === "ashby" ? fuente : undefined;
  const v = crearVacante(fuente, { idExterno: id, titulo: `Backend ${id}`, empresa: `Acme ${id}`, url: `https://ejemplo.com/${id}`, descripcion, ats: ats ?? deTablero });
  if (!v) throw new Error("vacante inválida");
  return puntuar(v, CV, RESPUESTAS_VACIAS, HOY);
}

describe("cola diaria", () => {
  it("respeta la meta del día y descuenta lo ya enviado hoy", () => {
    let tracker = crear([], { empresa: "X", puesto: "Y" }, HOY, "p1");
    tracker = marcarPostulada(tracker, "p1", [...SELLO_ITEMS], HOY);
    const vacantes = ["1", "2", "3", "4"].map((i) => vp(i, "lever"));
    const cola = armarCola(vacantes, tracker, { metaDiaria: 3, metaFreelance: 0, topePorFuente: 10 }, HOY);
    expect(enviadasHoy(tracker, HOY)).toBe(1);
    expect(cola.faltanHoy).toBe(2);
    expect(cola.items).toHaveLength(2);
  });

  it("deja una vacante por empresa y ninguna donde ya hay un proceso abierto", () => {
    let tracker = crear([], { empresa: "acme 1", puesto: "Otro" }, HOY, "p1");
    tracker = marcarPostulada(tracker, "p1", [...SELLO_ITEMS], HOY);
    const repetida = { ...vp("3", "ashby"), vacante: { ...vp("3", "ashby").vacante, empresa: "Acme 2" } };
    const cola = armarCola([vp("1", "lever"), vp("2", "lever"), repetida], tracker, { metaDiaria: 10, metaFreelance: 0, topePorFuente: 10 }, HOY);
    expect(cola.items.map((x) => x.vacante.empresa)).toEqual(["Acme 2"]);
  });

  it("primero las que llena la extensión, aunque otras puntúen más", () => {
    const aMano = Array.from({ length: 10 }, (_, i) => vp(`m${i}`, "getonboard", undefined, "workable"));
    const llenables = Array.from({ length: 4 }, (_, i) => vp(`g${i}`, "greenhouse", "Requisitos: Node.js, PostgreSQL, Docker, Kafka y Redis.", "greenhouse"));
    expect(Math.max(...llenables.map((x) => x.prioridad.valor!))).toBeLessThan(aMano[0].prioridad.valor!);
    const cola = armarCola([...aMano, ...llenables], [], { metaDiaria: 6, metaFreelance: 0, topePorFuente: 10 }, HOY);
    expect(cola.items.map((x) => x.vacante.ats)).toEqual(["greenhouse", "greenhouse", "greenhouse", "greenhouse", "workable", "workable"]);
    // Sin ninguna que llenar, el día se completa con las demás.
    expect(armarCola(aMano, [], { metaDiaria: 6, metaFreelance: 0, topePorFuente: 10 }, HOY).items).toHaveLength(6);
  });

  it("no entra ninguna que mande a la página de una bolsa de trabajo", () => {
    const porBolsa = (["getonboard", "remotive", "remoteok", "jobicy", "arbeitnow", "adzuna", "jooble"] as const).map((f) => vp(f, f));
    expect(porBolsa.every((x) => x.prioridad.valor! >= 56)).toBe(true);
    const cola = armarCola([...porBolsa, vp("d", "greenhouse", undefined, "greenhouse")], [], { metaDiaria: 10, metaFreelance: 0, topePorFuente: 10 }, HOY);
    expect(cola.items.map((x) => x.vacante.fuente)).toEqual(["greenhouse"]);
  });

  it("los tableros de una misma empresa cuentan como una", () => {
    const de = (id: string, empresa: string) => ({ ...vp(id, "greenhouse"), vacante: { ...vp(id, "greenhouse").vacante, empresa } });
    const cola = armarCola([de("1", "Spin - Job Board"), de("2", "Job Board Spin"), de("3", "Spin Careers"), de("4", "Clara")], [], { metaDiaria: 10, metaFreelance: 0, topePorFuente: 10 }, HOY);
    expect(cola.items).toHaveLength(2);
    const enTablero = (id: string, empresa: string) => ({ ...vp(id, "greenhouse"), vacante: { ...vp(id, "greenhouse").vacante, idExterno: `spin/${id}`, empresa } });
    const otra = armarCola([enTablero("5", "Spin - Job Board External"), enTablero("6", "Candidatos Externos")], [], { metaDiaria: 10, metaFreelance: 0, topePorFuente: 10 }, HOY);
    expect(otra.items).toHaveLength(1);
  });

  it("no pasa del tope por plataforma y reparte entre fuentes", () => {
    const vacantes = [vp("a", "lever"), vp("b", "lever"), vp("c", "lever"), vp("d", "ashby")];
    const cola = armarCola(vacantes, [], { metaDiaria: 10, metaFreelance: 0, topePorFuente: 2 }, HOY);
    expect(cola.items.map((x) => x.vacante.fuente).sort()).toEqual(["ashby", "lever", "lever"]);
  });

  it("reparte el día entre empleos y propuestas freelance, cada uno con su meta", () => {
    const proyecto = (id: string) => {
      const v = crearVacante("freelancer", {
        idExterno: id,
        titulo: `API ${id}`,
        empresa: "Cliente",
        url: `https://www.freelancer.com/projects/nodejs/${id}`,
        descripcion: "Node.js REST API con PostgreSQL y Docker.",
        tipo: "proyecto",
      });
      if (!v) throw new Error("proyecto inválido");
      return puntuar(v, CV, RESPUESTAS_VACIAS, HOY);
    };
    const empleos = Array.from({ length: 12 }, (_, i) => vp(`e${i}`, i % 2 ? "lever" : "ashby"));
    const proyectos = Array.from({ length: 5 }, (_, i) => proyecto(`p${i}`));
    const ajustes = { metaDiaria: 9, metaFreelance: 3, topePorFuente: 10 };

    const cola = armarCola([...empleos, ...proyectos], [], ajustes, HOY);
    expect(cola.items.filter((v) => v.vacante.tipo === "proyecto")).toHaveLength(3);
    expect(cola.items.filter((v) => v.vacante.tipo !== "proyecto")).toHaveLength(9);
    expect(cola.faltanHoy).toBe(12);
    expect(cola.items.slice(0, 9).every((v) => v.vacante.tipo !== "proyecto")).toBe(true);

    // Lo enviado hoy se descuenta de su propia meta: una propuesta en Freelancer.com no cuenta como empleo.
    let tracker = crear([], { empresa: "Cliente", puesto: "API", url: "https://www.freelancer.com/projects/nodejs/x" }, HOY, "f1");
    tracker = marcarPostulada(tracker, "f1", [...SELLO_ITEMS], HOY);
    tracker = crear(tracker, { empresa: "Acme", puesto: "Backend", url: "https://jobs.lever.co/acme/1" }, HOY, "e1");
    tracker = marcarPostulada(tracker, "e1", [...SELLO_ITEMS], HOY);
    const despues = armarCola([...empleos, ...proyectos], tracker, ajustes, HOY);
    expect(despues.empleos).toEqual({ enviadas: 1, meta: 9 });
    expect(despues.freelance).toEqual({ enviadas: 1, meta: 3 });
    expect(despues.items.filter((v) => v.vacante.tipo === "proyecto")).toHaveLength(2);
    expect(despues.items.filter((v) => v.vacante.tipo !== "proyecto")).toHaveLength(8);
  });

  it("deja fuera las que conviene descartar (fraudes, afinidad muy baja)", () => {
    const fraude = vp("f", "lever", "Node.js. Requiere inversión inicial de $2,000 para tu kit. Envía tu CURP y tu INE por WhatsApp. Solo comisiones.");
    expect(fraude.prioridad.recomendacion).toBe("descartar");
    expect(armarCola([fraude, vp("ok", "lever")], [], { metaDiaria: 10, metaFreelance: 0, topePorFuente: 10 }, HOY).items.map((x) => x.vacante.idExterno)).toEqual(["ok"]);
  });

  it("no completa la meta con vacantes que no encajan ni con las que no se pudieron analizar", () => {
    const con = (id: string, valor: number | null) => ({ ...vp(id, "greenhouse"), prioridad: { ...vp(id, "greenhouse").prioridad, valor, recomendacion: "revisar" as const } });
    const cola = armarCola([con("a", 80), con("b", 55), con("c", 45), con("d", null)], [], { metaDiaria: 10, metaFreelance: 0, topePorFuente: 10 }, HOY);
    expect(cola.items.map((x) => x.vacante.idExterno)).toEqual(["a"]);
    expect(cola.faltanHoy).toBe(10);
  });

  it("explica en una línea por qué encaja", () => {
    // Kubernetes no cuenta como faltante: el CV tiene Docker, de la misma familia (transferible).
    expect(motivoPrincipal(vp("m", "lever", "Requisitos: Node.js, PostgreSQL y Kubernetes."))).toBe("Cubres 2 de 3 requisitos.");
    expect(motivoPrincipal(vp("n", "lever", "Requisitos: Node.js, PostgreSQL y Scrum."))).toBe("Cubres 2 de 3 requisitos; te falta Agile / Scrum.");
  });
});
