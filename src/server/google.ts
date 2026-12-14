import { createHash, randomBytes } from "node:crypto";

/**
 * «Entrar con Google» (OpenID Connect, flujo de código con PKCE). El id_token llega directo de Google por HTTPS en
 * respuesta a nuestro secreto, así que basta revisar para quién es, quién lo emitió, su vigencia y el nonce.
 */

export const COOKIE_GOOGLE = "et_google";

export interface ClienteGoogle {
  id: string;
  secreto: string;
}

export function clienteGoogle(env: Record<string, string | undefined> = process.env): ClienteGoogle | null {
  const id = env.GOOGLE_CLIENT_ID?.trim() ?? "";
  const secreto = env.GOOGLE_CLIENT_SECRET?.trim() ?? "";
  return id && secreto ? { id, secreto } : null;
}

export interface Intento {
  state: string;
  verifier: string;
  nonce: string;
  volver: string;
}

const azar = () => randomBytes(32).toString("base64url");

export const nuevoIntento = (volver: string): Intento => ({ state: azar(), verifier: azar(), nonce: azar(), volver });

export const guardarIntento = (i: Intento) => Buffer.from(JSON.stringify(i)).toString("base64url");

export function leerIntento(galleta: string | undefined): Intento | null {
  if (!galleta) return null;
  try {
    const i = JSON.parse(Buffer.from(galleta, "base64url").toString("utf8")) as Partial<Intento>;
    const completo = [i.state, i.verifier, i.nonce, i.volver].every((v) => typeof v === "string" && v.length > 0);
    return completo ? (i as Intento) : null;
  } catch {
    return null;
  }
}

export function urlDeAutorizacion(cliente: ClienteGoogle, redirectUri: string, i: Intento): string {
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.search = new URLSearchParams({
    client_id: cliente.id,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "openid email",
    state: i.state,
    nonce: i.nonce,
    code_challenge: createHash("sha256").update(i.verifier).digest("base64url"),
    code_challenge_method: "S256",
    prompt: "select_account",
  }).toString();
  return url.toString();
}

export interface IdentidadGoogle {
  sub: string;
  correo: string;
}

export function validarIdToken(idToken: string, clienteId: string, nonce: string, ahoraMs = Date.now()): IdentidadGoogle | null {
  const partes = idToken.split(".");
  if (partes.length !== 3) return null;
  try {
    const p = JSON.parse(Buffer.from(partes[1], "base64url").toString("utf8")) as Record<string, unknown>;
    if (p.iss !== "https://accounts.google.com" && p.iss !== "accounts.google.com") return null;
    if (p.aud !== clienteId || p.nonce !== nonce) return null;
    if (typeof p.exp !== "number" || p.exp * 1000 <= ahoraMs) return null;
    if (p.email_verified !== true || typeof p.email !== "string" || typeof p.sub !== "string" || !p.sub) return null;
    return { sub: p.sub, correo: p.email.toLowerCase() };
  } catch {
    return null;
  }
}

export async function canjearCodigo(cliente: ClienteGoogle, codigo: string, redirectUri: string, i: Intento): Promise<IdentidadGoogle | null> {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code: codigo,
      client_id: cliente.id,
      client_secret: cliente.secreto,
      redirect_uri: redirectUri,
      code_verifier: i.verifier,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) return null;
  const datos = (await res.json()) as { id_token?: unknown };
  return typeof datos.id_token === "string" ? validarIdToken(datos.id_token, cliente.id, i.nonce) : null;
}
