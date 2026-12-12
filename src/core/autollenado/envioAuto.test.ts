// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import type { DatosAutollenado } from "./campos";
import { capturarRespuestas, elegirSugerencias, parecePostulacionEnviada, verificar } from "./dom";
import { decidirEnvio, estadoDeHoy, TOPE_DIARIO, urlDelFormulario } from "./envioAuto";

const HOST = "job-boards.greenhouse.io";
const estado = estadoDeHoy(undefined);

function formulario(extra = "") {
  document.body.innerHTML = `<form>
    <label for="cv">Resume</label><input id="cv" type="file" />
    <label for="n">First name</label><input id="n" value="Ana" required />
    ${extra}<button type="submit">Submit application</button></form>`;
  const dt = new DataTransfer();
  dt.items.add(new File(["x"], "cv.pdf"));
  (document.getElementById("cv") as HTMLInputElement).files = dt.files;
}

describe("envío automático", () => {
  beforeEach(() => formulario());

  it("envía un formulario completo", () => {
    expect(decidirEnvio(document, HOST, estado).puede).toBe(true);
  });

  it("no envía si falta un obligatorio", () => {
    formulario(`<label for="q">Why us?</label><textarea id="q" required></textarea>`);
    expect(decidirEnvio(document, HOST, estado).puede).toBe(false);
  });

  it("no envía con captcha a la vista", () => {
    formulario(`<div class="h-captcha"></div>`);
    expect(decidirEnvio(document, HOST, estado).puede).toBe(false);
  });

  it("no envía sin CV adjunto", () => {
    (document.getElementById("cv") as HTMLInputElement).value = "";
    document.getElementById("cv")!.remove();
    expect(decidirEnvio(document, HOST, estado).puede).toBe(false);
  });

  it("respeta el tope diario y los sitios permitidos", () => {
    expect(decidirEnvio(document, HOST, { ...estado, enviadasHoy: TOPE_DIARIO }).puede).toBe(false);
    expect(decidirEnvio(document, "www.linkedin.com", estado).puede).toBe(false);
  });

  it("abre directo el formulario y descarta lo que no es de un ATS", () => {
    expect(urlDelFormulario("https://jobs.lever.co/acme/123")).toBe("https://jobs.lever.co/acme/123/apply");
    expect(urlDelFormulario("https://jobs.ashbyhq.com/acme/123/application")).toBe("https://jobs.ashbyhq.com/acme/123/application");
    expect(urlDelFormulario("https://job-boards.greenhouse.io/acme/jobs/1")).toBe("https://job-boards.greenhouse.io/acme/jobs/1");
    expect(urlDelFormulario("https://www.linkedin.com/jobs/view/1")).toBeNull();
  });

  it("el contador diario se reinicia al cambiar de día", () => {
    const ayer = estadoDeHoy({ auto: true, supervisadas: 5, enviadasHoy: 9 }, new Date(2026, 0, 1));
    const hoy = estadoDeHoy(ayer, new Date(2026, 0, 2));
    expect(hoy).toMatchObject({ auto: true, supervisadas: 5, enviadasHoy: 0 });
  });
});

describe("confirmación de envío", () => {
  it("reconoce la de Ashby", () => {
    const texto = "Success Thanks for your application! It was successfully submitted. We'll contact you if there are next steps.";
    expect(parecePostulacionEnviada("https://jobs.ashbyhq.com/acme/1/application", texto)).toBe(true);
  });
});

describe("campos de Ashby", () => {
  const html = `<div><label class="_required_x" for="q">Are you currently based in Latin America?</label>
    <div class="ashby-application-form-input-yesno"><button data-option="yes">Yes</button><button data-option="no">No</button><input type="checkbox" name="q"></div></div>
    <div class="_fieldEntry_x"><label class="_required_x" for="loc">Location</label><div><input role="combobox"></div></div>`;

  it("cuenta como obligatorios los que solo lo dicen con una clase", () => {
    document.body.innerHTML = html;
    expect(verificar(document).map((c) => c.etiqueta).sort()).toEqual(["Are you currently based in Latin America?", "Location"]);
  });

  it("da por contestado el sí o no cuando hay un botón marcado", () => {
    document.body.innerHTML = html;
    document.querySelector("[data-option='yes']")?.setAttribute("aria-pressed", "true");
    expect(verificar(document).map((c) => c.etiqueta)).toEqual(["Location"]);
  });
});

describe("buscadores", () => {
  const datos = (extra: object) => ({ respuestas: {}, aprendidas: {}, ...extra }) as unknown as DatosAutollenado;
  const montar = (sugerencias: string[]) => {
    document.body.innerHTML = `<label for="l">Location</label><input id="l" role="combobox"><ul></ul>`;
    const campo = document.querySelector("input") as HTMLInputElement;
    campo.addEventListener("input", () => {
      (document.querySelector("ul") as HTMLElement).innerHTML = sugerencias.map((s) => `<li role="option">${s}</li>`).join("");
      for (const li of Array.from(document.querySelectorAll("li"))) li.addEventListener("click", () => (campo.value = li.textContent ?? ""));
    });
    return campo;
  };

  it("elige la sugerencia igual a lo que contestaste antes", async () => {
    const campo = montar(["Morelia, Colombia", "Morelia, Michoacán, Mexico"]);
    await elegirSugerencias(document, datos({ aprendidas: { location: "Morelia, Michoacán, Mexico" } }), 500);
    expect(campo.value).toBe("Morelia, Michoacán, Mexico");
  });

  it("sin país ni respuesta previa, toma la primera", async () => {
    const campo = montar(["Morelia, Michoacán, Mexico", "Morella, Spain"]);
    await elegirSugerencias(document, datos({ ciudad: "Morelia" }), 500);
    expect(campo.value).toBe("Morelia, Michoacán, Mexico");
  });

  it("aprende lo que elegiste en un buscador", () => {
    montar([]).value = "Morelia, Michoacán, Mexico";
    expect(capturarRespuestas(document)).toEqual([{ clave: "location", etiqueta: "Location", valor: "Morelia, Michoacán, Mexico" }]);
  });
});
