import type { ContextoFuente, FuenteDeEmpresas, FuenteVacantes, Http } from "@/core/vacantes/fuentes";
import type { Novedad } from "@/core/vacantes/preferencias";
import type { FuenteId } from "@/core/vacantes/vacante";
import { arbeitnow, getOnBoard, himalayas, jobicy, remoteOk, remotive } from "./agregadores";
import { adzuna, jooble, usaJobs } from "./con-clave";
import { ashby, greenhouse, lever } from "./empresas";
import { braintrust, freelancer } from "./freelance";

export const ADAPTADORES: Record<FuenteId, FuenteVacantes> = {
  getonboard: getOnBoard,
  remotive,
  remoteok: remoteOk,
  jobicy,
  himalayas,
  arbeitnow,
  greenhouse,
  lever,
  ashby,
  adzuna,
  jooble,
  usajobs: usaJobs,
  freelancer,
  braintrust,
};

/** La primera lista: con ella se guardaron las preferencias que aún no dicen su versión de catálogo. */
const EMPRESAS_V1: Record<FuenteDeEmpresas, string[]> = {
  greenhouse: ["wizeline", "clara", "sezzle", "spin", "stripe", "gitlab", "twilio", "okta", "cloudflare", "mongodb"],
  lever: ["kavak", "bluecoding", "toptal"],
  ashby: ["kueski", "belvo", "supabase", "posthog", "zapier"],
};

/**
 * Agregadas el 2026-12-03, cada una con al menos una vacante de tecnología en México, LatAm/Américas o remota mundial
 * según su API pública ese día. Primero las que más tenían.
 */
const EMPRESAS_AGREGADAS: Record<FuenteDeEmpresas, string[]> = {
  greenhouse: [
    "canonical", "alpaca", "caylent", "dropbox", "customerio", "platacard", "circleci", "lyft", "scopely", "crunchyroll", "cognite",
    "ninjaone", "cloudbeds", "doitintl", "mixpanel", "salesloft", "coursera", "justworks", "getnet", "bugcrowd", "prolific", "turing",
  ],
  lever: ["metabase", "jumpcloud", "coupa", "fintual", "tala", "xepelin", "zartis", "kinsta"],
  ashby: ["truelogic", "nubank", "railway", "clickhouse", "resend", "nelo", "toku", "aplazo", "percona", "addi", "elevenlabs", "sardine", "cognition", "lambda"],
};

/** Agregadas el 2026-12-27 con el mismo criterio, entre 508 empresas revisadas. */
const EMPRESAS_V3: Record<FuenteDeEmpresas, string[]> = {
  greenhouse: ["opentable", "samsara", "datadog", "verkada", "vtex"],
  lever: ["airtm"],
  ashby: ["silver", "skydropx"],
};

/** Lo agregado en cada versión del catálogo, para quien ya tenía sus preferencias guardadas (ver sumarNovedades). */
export const NOVEDADES: Novedad[] = [
  { version: 2, empresas: EMPRESAS_AGREGADAS },
  { version: 3, empresas: EMPRESAS_V3, fuentes: ["getonboard", "himalayas", "greenhouse", "lever", "ashby"] },
];

/** Tableros para empezar; el usuario puede cambiarlos. */
export const EMPRESAS_INICIALES: Record<FuenteDeEmpresas, string[]> = {
  greenhouse: [...EMPRESAS_V1.greenhouse, ...EMPRESAS_AGREGADAS.greenhouse, ...EMPRESAS_V3.greenhouse],
  lever: [...EMPRESAS_V1.lever, ...EMPRESAS_AGREGADAS.lever, ...EMPRESAS_V3.lever],
  ashby: [...EMPRESAS_V1.ashby, ...EMPRESAS_AGREGADAS.ashby, ...EMPRESAS_V3.ashby],
};

const CLAVES = ["ADZUNA_APP_ID", "ADZUNA_APP_KEY", "JOOBLE_API_KEY", "USAJOBS_API_KEY", "USAJOBS_EMAIL"] as const;

export function clavesDelEntorno(): Record<string, string | undefined> {
  return Object.fromEntries(CLAVES.map((k) => [k, process.env[k]?.trim() || undefined]));
}

const MAX_BYTES = 15 * 1024 * 1024;

/** Cliente HTTP real: tiempo límite (25 s: desde Vercel algunas fuentes tardan más que desde México), tope de tamaño y errores con el código. */
export function httpReal(timeoutMs = 25_000): Http {
  return {
    async json(url, init) {
      const res = await fetch(url, {
        method: init?.method ?? "GET",
        headers: { Accept: "application/json", "User-Agent": "EmpleaTech/1.0 (+https://empleatech.site)", ...init?.headers },
        body: init?.body,
        signal: AbortSignal.timeout(timeoutMs),
        redirect: "follow",
        cache: "no-store",
      });
      if (!res.ok) throw new Error(`respondió ${res.status}`);
      const largo = Number(res.headers.get("content-length") ?? 0);
      if (largo > MAX_BYTES) throw new Error("respuesta demasiado grande");
      const texto = await res.text();
      if (texto.length > MAX_BYTES) throw new Error("respuesta demasiado grande");
      try {
        return JSON.parse(texto) as unknown;
      } catch {
        throw new Error("no respondió JSON");
      }
    },
  };
}

export function contextoReal(ahora = new Date()): ContextoFuente {
  return { http: httpReal(), claves: clavesDelEntorno(), ahora };
}
