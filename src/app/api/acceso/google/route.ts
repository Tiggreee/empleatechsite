import { NextResponse } from "next/server";
import { rutaDeRegreso } from "@/core/acceso/regreso";
import { entrarConGoogle } from "@/server/cuenta";
import { conSesion, galletaDe } from "@/server/dosPasos";
import { COOKIE_GOOGLE, canjearCodigo, clienteGoogle, guardarIntento, leerIntento, nuevoIntento, urlDeAutorizacion } from "@/server/google";
import { COOKIE_REGISTRO, DURACION_REGISTRO, guardarRegistro } from "@/server/registro";
import { accesoConContrasena } from "@/server/sesion";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const GALLETA = { httpOnly: true, secure: true, sameSite: "lax", path: "/api/acceso" } as const;

function redirigir(url: string | URL) {
  const res = NextResponse.redirect(url);
  res.headers.set("Cache-Control", "no-store");
  return res;
}

/** Sin `code` ni `error`, empieza; con ellos, es Google de regreso. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const cliente = clienteGoogle();
  if (!accesoConContrasena() || !cliente) return NextResponse.json({ error: "Entrar con Google no está activado." }, { status: 404 });
  const redirectUri = `${url.origin}${url.pathname}`;
  const fallo = (motivo: "google" | "cupo") => {
    const res = redirigir(new URL(`/entrar?error=${motivo}`, url.origin));
    res.cookies.set(COOKIE_GOOGLE, "", { ...GALLETA, maxAge: 0 });
    return res;
  };

  const codigo = url.searchParams.get("code");
  if (!codigo && !url.searchParams.has("error")) {
    const intento = nuevoIntento(rutaDeRegreso(url.searchParams.get("volver"), url.origin));
    const res = redirigir(urlDeAutorizacion(cliente, redirectUri, intento));
    res.cookies.set(COOKIE_GOOGLE, guardarIntento(intento), { ...GALLETA, maxAge: 600 });
    return res;
  }

  try {
    const intento = leerIntento(galletaDe(request, COOKIE_GOOGLE));
    if (!codigo || !intento || url.searchParams.get("state") !== intento.state) return fallo("google");
    const identidad = await canjearCodigo(cliente, codigo, redirectUri, intento);
    if (!identidad) return fallo("google");
    const entrada = await entrarConGoogle(identidad.sub, identidad.correo);
    if (entrada.tipo === "cupo") return fallo("cupo");
    if (entrada.tipo === "aceptar") {
      // Cuenta nueva, o el aviso cambió: primero acepta en /entrar. Todavía no se guarda nada.
      const pantalla = new URL("/entrar", url.origin);
      pantalla.searchParams.set("volver", rutaDeRegreso(intento.volver, url.origin));
      const res = redirigir(pantalla);
      res.cookies.set(COOKIE_REGISTRO, guardarRegistro({ sub: identidad.sub, correo: identidad.correo, nueva: entrada.nueva }), { ...GALLETA, maxAge: DURACION_REGISTRO });
      res.cookies.set(COOKIE_GOOGLE, "", { ...GALLETA, maxAge: 0 });
      return res;
    }
    const sesion = await conSesion(null, entrada.sello);
    const res = redirigir(new URL(rutaDeRegreso(intento.volver, url.origin), url.origin));
    for (const galleta of sesion.cookies.getAll()) res.cookies.set(galleta);
    res.cookies.set(COOKIE_GOOGLE, "", { ...GALLETA, maxAge: 0 });
    // Si el navegador traía la copia local de otra cuenta, no pasa a esta.
    res.headers.set("Clear-Site-Data", '"storage"');
    return res;
  } catch (error) {
    console.error(error);
    return fallo("google");
  }
}
