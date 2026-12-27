/**
 * Dónde trabaja la extensión: llena el formulario de postulación. Debe coincidir con
 * los `content_scripts` de extension/manifest.json (lo revisa cobertura.test.ts).
 */
export const SITIOS_FORMULARIO = ["boards.greenhouse.io", "job-boards.greenhouse.io", "jobs.lever.co", "jobs.ashbyhq.com", "app.usebraintrust.com"] as const;

/**
 * Plataformas freelance donde la extensión no entra, ni con clic en su icono: sus reglas limitan la automatización y
 * podrían suspender la cuenta de la persona. La propuesta se arma en la app y se copia y pega.
 */
const SITIOS_SIN_EXTENSION = ["workana.com", "upwork.com", "freelancer.com"] as const;

export function sinExtension(url: string | undefined): boolean {
  try {
    const host = new URL(url ?? "").hostname.toLowerCase();
    return SITIOS_SIN_EXTENSION.some((s) => host === s || host.endsWith(`.${s}`));
  } catch {
    return false;
  }
}

export type Cobertura = "formulario" | "copiar";

/** Cómo se llena esa dirección: la extensión, copiando tu propuesta, o null si es a mano. */
export function coberturaDe(url: string | undefined): Cobertura | null {
  let host: string;
  try {
    host = new URL(url ?? "").hostname.toLowerCase();
  } catch {
    return null;
  }
  if ((SITIOS_FORMULARIO as readonly string[]).includes(host)) return "formulario";
  if (sinExtension(url)) return "copiar";
  return null;
}
