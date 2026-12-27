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

  it("reconoce el CV cuando Greenhouse ya quitó el campo y dejó solo el nombre del archivo", () => {
    const zona = (etiqueta: string) => `<div class="file-upload" role="group"><div>${etiqueta}</div><div class="file-upload__wrapper"><div class="file-upload__filename">Ana.pdf</div></div></div>`;
    formulario(zona("Resume/CV*"));
    document.getElementById("cv")!.remove();
    expect(decidirEnvio(document, HOST, estado).puede).toBe(true);
    formulario(zona("Cover Letter"));
    document.getElementById("cv")!.remove();
    expect(decidirEnvio(document, HOST, estado)).toEqual({ puede: false, motivo: "Falta el CV." });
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

describe("buscadores de Greenhouse (react-select junto a la lista de países del teléfono)", () => {
  const datos = { respuestas: {}, aprendidas: {}, ciudad: "Morelia", paisResidencia: "MX" } as unknown as DatosAutollenado;
  // La lista del teléfono ya está en la página antes de escribir nada.
  const montar = () => {
    document.body.innerHTML = `
      <ul id="iti-0__country-listbox" role="listbox"><li role="option" id="pais">Mexico +52</li></ul>
      <div class="select__container"><label for="loc">Location (City)*</label>
        <div class="select-shell"><div><div class="select__control"><input class="select__input" id="loc" role="combobox" aria-required="true"></div></div>
        <input required tabindex="-1" aria-hidden="true" class="requiredInput"></div></div>`;
    const campo = document.getElementById("loc") as HTMLInputElement;
    let elegidoDelTelefono = false;
    document.getElementById("pais")?.addEventListener("click", () => (elegidoDelTelefono = true));
    return { campo, delTelefono: () => elegidoDelTelefono };
  };

  it("elige de su propia lista, no de la de países del teléfono", async () => {
    const { campo, delTelefono } = montar();
    campo.addEventListener("input", () => {
      campo.setAttribute("aria-controls", "lista-loc");
      if (document.getElementById("lista-loc")) return;
      document.body.insertAdjacentHTML("beforeend", `<div id="lista-loc" role="listbox"><div role="option">Morelia, Michoacán, Mexico</div></div>`);
      document.querySelector("#lista-loc [role='option']")?.addEventListener("click", () => {
        campo.closest(".select__control")?.insertAdjacentHTML("afterbegin", `<div class="select__single-value">Morelia, Michoacán, Mexico</div>`);
        campo.value = "";
      });
    });
    expect(await elegirSugerencias(document, datos, 500)).toBe(1);
    expect(delTelefono()).toBe(false);
    expect(document.querySelector(".select__single-value")?.textContent).toBe("Morelia, Michoacán, Mexico");
  });

  it("si el primer clic no elige porque la lista se redibujó, vuelve a intentar", async () => {
    const { campo } = montar();
    let clics = 0;
    campo.addEventListener("input", () => {
      campo.setAttribute("aria-controls", "lista-loc");
      if (document.getElementById("lista-loc") || !campo.value) return;
      document.body.insertAdjacentHTML("beforeend", `<div id="lista-loc" role="listbox"><div role="option">Morelia, Michoacán, Mexico</div></div>`);
      document.querySelector("#lista-loc [role='option']")?.addEventListener("click", () => {
        if (++clics === 2) campo.closest(".select__control")?.insertAdjacentHTML("afterbegin", `<div class="select__single-value">Morelia, Michoacán, Mexico</div>`);
      });
    });
    expect(await elegirSugerencias(document, datos, 500)).toBe(1);
    expect(clics).toBe(2);
  });

  it("lo escrito sin elegir no cuenta, y la pregunta aparece una sola vez y con su nombre", () => {
    const { campo } = montar();
    campo.value = "Morelia";
    expect(verificar(document).map((c) => c.etiqueta)).toEqual(["Location (City)"]);
  });
});
