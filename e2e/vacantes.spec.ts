import pg from "pg";
import { expect, test, type Page } from "./base";
import { urlBaseE2e } from "./preparar-base";

const CV = "Ana Torres. Desarrolladora backend con 5 años de experiencia con Node.js, TypeScript, Docker y PostgreSQL. APIs REST. Inglés avanzado.";

async function guardarCv(page: Page) {
  await page.goto("/cv");
  await page.getByRole("button", { name: /Subir mi CV|Agregar CV/ }).first().click();
  await page.getByLabel(/Texto del CV/).fill(CV);
  await page.getByRole("button", { name: "Guardar CV" }).click();
  await expect(page.getByText("CV guardado.")).toBeVisible();
}

async function configurarYBuscar(page: Page) {
  await page.goto("/vacantes");
  await page.getByLabel("Puestos o palabras clave").fill("Backend Developer");
  await page.getByRole("button", { name: "Guardar preferencias" }).click();
  await expect(page.getByText("Preferencias guardadas.")).toBeVisible();
  await page.getByRole("button", { name: "Buscar ahora" }).click();
  await expect(page.getByText(/Encontramos \d+ vacantes? nuevas?/)).toBeVisible();
}

test.describe("Vacantes", () => {
  test("sin CV pide subirlo primero", async ({ page }) => {
    await page.goto("/vacantes");
    await expect(page.getByText("Primero sube tu CV")).toBeVisible();
    await expect(page.getByRole("button", { name: "Buscar ahora" })).toHaveCount(0);
  });

  test("busca en las plataformas, filtra lo que no aplica y marca las ofertas riesgosas", async ({ page }) => {
    await guardarCv(page);
    await configurarYBuscar(page);

    const tarjetas = page.locator("article");
    await expect(tarjetas).toHaveCount(3);
    await expect(page.getByRole("article", { name: /Chef/ })).toHaveCount(0);
    await expect(page.getByRole("article", { name: /Wizeline/ })).toBeVisible();
    await expect(page.getByRole("article", { name: /Nodo Pagos/ }).getByText("3,000–4,200 USD /mes")).toBeVisible();

    const riesgosa = page.getByRole("article", { name: /Estafa Rápida/ });
    await expect(riesgosa.getByText("Oferta riesgosa")).toBeVisible();
    await expect(riesgosa.getByText("Conviene descartar")).toBeVisible();
    await expect(riesgosa.getByRole("link", { name: /Ver en Remotive/ })).toHaveAttribute("href", "https://remotive.com/remote-jobs/software-dev/backend-engineer-101");

    await expect(page.getByText("Resultado por plataforma")).toBeVisible();
    await expect(page.getByText("requiere clave", { exact: true })).toHaveCount(3);
  });

  test("descartar y guardar en postulaciones; la segunda búsqueda respeta los intervalos", async ({ page }) => {
    await guardarCv(page);
    await configurarYBuscar(page);

    await page.getByRole("article", { name: /Estafa Rápida/ }).getByRole("button", { name: "Descartar" }).click();
    await expect(page.getByRole("article", { name: /Estafa Rápida/ })).toHaveCount(0);
    await expect(page.getByRole("tab", { name: "Descartadas (1)" })).toBeVisible();

    await page.getByRole("article", { name: /Wizeline/ }).getByRole("button", { name: "Guardar en postulaciones" }).click();
    await expect(page.getByText(/pasó a tus postulaciones/)).toBeVisible();
    await expect(page.getByRole("tab", { name: "Guardadas (1)" })).toBeVisible();

    await page.getByRole("button", { name: "Buscar ahora" }).click();
    await expect(page.getByText("No hay vacantes nuevas por ahora.")).toBeVisible();
    await expect(page.getByText(/consultada hace poco; disponible en \d+ min/).first()).toBeVisible();
    // La descartada no vuelve a aparecer.
    await expect(page.getByRole("article", { name: /Estafa Rápida/ })).toHaveCount(0);

    await page.goto("/postulaciones");
    await expect(page.getByText("Senior Backend Developer (Node.js)", { exact: true })).toBeVisible();
  });
});

test("si cambias tus respuestas, las vacantes se vuelven a puntuar solas", async ({ page }) => {
  await guardarCv(page);
  await configurarYBuscar(page);
  const wizeline = page.getByRole("article", { name: /Wizeline/ });
  await wizeline.getByText("Por qué esta prioridad").click();
  await expect(wizeline.getByText(/Pide nivel senior/)).toHaveCount(0);

  await page.goto("/perfil");
  await page.getByLabel("Años de experiencia").fill("2");
  await page.getByRole("button", { name: "Guardar respuestas" }).click();
  await expect(page.getByText("Respuestas guardadas.")).toBeVisible();

  await page.goto("/vacantes");
  const otra = page.getByRole("article", { name: /Wizeline/ });
  await otra.getByText("Por qué esta prioridad").click();
  await expect(otra.getByText("Pide nivel senior y tienes 2 años de experiencia (tope 40)")).toBeVisible();
});

test("una vacante de hace más de 30 días deja de mostrarse; en el tablero de la empresa cuenta si sigue abierta", async ({ page }) => {
  await guardarCv(page);
  await configurarYBuscar(page);
  await expect(page.locator("article")).toHaveCount(3);

  const base = new pg.Client({ connectionString: urlBaseE2e() });
  await base.connect();
  const vieja = new Date(Date.now() - 60 * 86_400_000).toISOString();
  const r = await base.query("update vacantes set datos_json = jsonb_set(datos_json, '{publicadaEn}', to_jsonb($1::text)) where estado = 'nueva' returning fuente", [vieja]);
  expect(r.rowCount).toBe(3);

  // Las tres son viejas. La de Wizeline viene de su tablero de Greenhouse, que solo publica lo que sigue abierto.
  await page.reload();
  await expect(page.locator("article")).toHaveCount(1);
  await expect(page.getByRole("article", { name: /Wizeline/ })).toBeVisible();
  await expect(page.getByRole("tab", { name: "Por revisar (1)" })).toBeVisible();

  // Si la búsqueda diaria deja de encontrarla, la cerraron.
  await base.query("update vacantes set actualizada_en = now() - interval '4 days' where datos_json->>'empresa' ilike '%Wizeline%'");
  await base.end();
  await page.reload();
  await expect(page.getByRole("tab", { name: "Por revisar (0)" })).toBeVisible();
  await expect(page.getByRole("article", { name: /Wizeline/ })).toHaveCount(0);
});

test("muchos proyectos freelance no le quitan lugar a los empleos", async ({ page }) => {
  await guardarCv(page);
  await configurarYBuscar(page);
  const base = new pg.Client({ connectionString: urlBaseE2e() });
  await base.connect();
  await base.query(
    `insert into vacantes (profile_id, id, fuente, datos_json, resumen_json, prioridad_json, score, huella, encontrada_en, actualizada_en)
     select profile_id, 'freelancer:' || n, 'freelancer', datos_json || jsonb_build_object('id', 'freelancer:' || n, 'fuente', 'freelancer', 'tipo', 'proyecto', 'publicadaEn', now()::text),
            resumen_json, prioridad_json, 100, huella, now(), now()
       from (select * from vacantes where datos_json->>'empresa' ilike '%Wizeline%') v, generate_series(1, 250) n`,
  );
  await base.end();
  const { vacantes } = (await (await page.request.get("/api/vacantes?estado=nueva")).json()) as { vacantes: { vacante: { tipo?: string } }[] };
  expect(vacantes.filter((v) => v.vacante.tipo !== "proyecto")).toHaveLength(3);
  expect(vacantes.filter((v) => v.vacante.tipo === "proyecto")).toHaveLength(60);
});

test("si la empresa quitó la vacante de su tablero, sale de la lista en la siguiente búsqueda", async ({ page }) => {
  await guardarCv(page);
  await configurarYBuscar(page);
  const base = new pg.Client({ connectionString: urlBaseE2e() });
  await base.connect();
  await base.query(
    `insert into vacantes (profile_id, id, fuente, datos_json, resumen_json, prioridad_json, score, huella, encontrada_en, actualizada_en)
     select profile_id, 'greenhouse:wizeline/999', fuente, datos_json || '{"id":"greenhouse:wizeline/999","idExterno":"wizeline/999","titulo":"Backend ya cerrada"}'::jsonb, resumen_json, prioridad_json, score, huella, now(), now()
       from vacantes where datos_json->>'empresa' ilike '%Wizeline%'`,
  );
  await base.query("delete from consultas_fuente");
  await base.end();
  await page.reload();
  await expect(page.getByRole("article", { name: /ya cerrada/ })).toBeVisible();
  await page.getByRole("button", { name: "Buscar ahora" }).click();
  await expect(page.getByText("Resultado por plataforma")).toBeVisible();
  await expect(page.getByRole("article", { name: /ya cerrada/ })).toHaveCount(0);
  await expect(page.getByRole("article", { name: /Wizeline/ })).toHaveCount(1);
});

test("lo que llegó de una plataforma que ya no usamos deja de mostrarse, aunque estuviera guardado", async ({ page }) => {
  await guardarCv(page);
  await configurarYBuscar(page);
  const base = new pg.Client({ connectionString: urlBaseE2e() });
  await base.connect();
  await base.query(
    `insert into vacantes (profile_id, id, fuente, datos_json, resumen_json, prioridad_json, score, huella, encontrada_en, actualizada_en)
     select profile_id, 'himalayas:1', 'himalayas', datos_json || '{"id":"himalayas:1","fuente":"himalayas","titulo":"Backend con anuncios"}'::jsonb, resumen_json, prioridad_json, 100, huella, now(), now()
       from vacantes where datos_json->>'empresa' ilike '%Wizeline%'`,
  );
  // Quien la tenía elegida en sus preferencias tampoco la vuelve a consultar.
  await base.query(`update profiles set busqueda_json = jsonb_set(busqueda_json, '{fuentes}', '["himalayas","greenhouse"]')`);
  await base.end();
  const datos = (await (await page.request.get("/api/vacantes?estado=nueva")).json()) as { vacantes: { vacante: { fuente: string } }[]; preferencias: { fuentes: string[] } };
  expect(datos.vacantes.map((v) => v.vacante.fuente)).not.toContain("himalayas");
  expect(datos.vacantes).toHaveLength(3);
  expect(datos.preferencias.fuentes).toEqual(["greenhouse"]);
  await page.reload();
  await expect(page.getByRole("tab", { name: "Por revisar (3)" })).toBeVisible();
  await expect(page.getByRole("article", { name: /Nodo Pagos/ }).getByText(/Por eso no entra a tu lista de hoy/)).toBeVisible();
  await expect(page.getByRole("article", { name: /Wizeline/ }).getByText(/Por eso no entra a tu lista de hoy/)).toHaveCount(0);
});
