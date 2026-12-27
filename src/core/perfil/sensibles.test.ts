import { describe, expect, it } from "vitest";
import { esSensible } from "./sensibles";

describe("datos sensibles", () => {
  it("reconoce la pregunta en español e inglés, con o sin acentos", () => {
    for (const p of ["Gender", "Género", "What are your pronouns?", "Race / Ethnicity", "¿Tienes alguna discapacidad?", "Disability Status", "Veteran status", "Religión", "Date of birth", "Estado civil", "Have you ever been convicted of a criminal offense?"]) {
      expect(esSensible(p), p).toBe(true);
    }
  });

  it("reconoce la respuesta aunque la etiqueta no diga nada", () => {
    for (const v of ["Female", "I am not a protected veteran", "Hispanic or Latino", "Yes, I have a disability"]) expect(esSensible("Please select one", v), v).toBe(true);
  });

  it("no confunde preguntas normales de trabajo", () => {
    for (const p of ["Have you been referred by any staff member?", "Years of experience with Java", "¿Cuál es tu salario esperado?", "Location", "What languages do you speak?", "Pasaje y transporte"]) {
      expect(esSensible(p, "Yes"), p).toBe(false);
    }
    expect(esSensible("Why us?", `${"Construí sistemas para clínicas. ".repeat(10)} veteran`)).toBe(false);
  });
});
