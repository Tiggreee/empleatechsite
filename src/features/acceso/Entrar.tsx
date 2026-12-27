"use client";

import { useEffect, useState, type FormEvent } from "react";
import { borrarEstadoLocal } from "@/storage/almacenes";
import { evaluarContrasena } from "@/core/acceso/fuerza";
import { rutaDeRegreso } from "@/core/acceso/regreso";
import { pedir } from "@/features/vacantes/cliente";
import { Aviso, Boton, Tarjeta } from "@/ui/ui";
import Medidor from "./Medidor";

interface EstadoAcceso {
  requerido: boolean;
  configurado: boolean;
  sesion: boolean;
  /** Ya escribiste bien tu contraseña; falta el código de tu app (dura 5 minutos). */
  segundoPaso: boolean;
  /** Las personas invitadas entran con Google. */
  google?: boolean;
  /** Volvió de Google y falta que acepte el aviso y los términos. */
  registro?: { correo: string; nueva: boolean };
}

const ERRORES: Record<string, string> = {
  google: "No pudimos entrar con Google. Intenta otra vez.",
  cupo: "Por ahora no hay lugar para cuentas nuevas.",
};

/** La «G» oficial de Google, sin alterar. */
function LogoGoogle() {
  return (
    <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}

/** Solo rutas internas: un enlace «/entrar?volver=…» no te saca de EmpleaTech (ver core/acceso/regreso). */
function destino(): string {
  return rutaDeRegreso(new URLSearchParams(window.location.search).get("volver"), window.location.origin);
}

/** Último paso con Google: sin marcar la casilla no se crea la cuenta ni se guarda el correo. */
function Aceptar({ correo, nueva, alCancelar }: { correo: string; nueva: boolean; alCancelar: () => void }) {
  const [acepta, setAcepta] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const enlace = "font-semibold text-texto underline underline-offset-4";

  async function mandar(accion: "aceptar" | "cancelar-registro") {
    setEnviando(true);
    setError(null);
    try {
      await pedir("/api/acceso", { method: "POST", body: JSON.stringify({ accion, acepta }) });
      if (accion === "aceptar") return window.location.assign(destino());
      alCancelar();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo entrar.");
      setEnviando(false);
    }
  }

  return (
    <form
      className="space-y-4"
      onSubmit={(ev) => {
        ev.preventDefault();
        void mandar("aceptar");
      }}
    >
      <p className="text-sm text-tenue">
        {nueva ? "Vas a crear tu cuenta con " : "Cambiamos el aviso de privacidad o los términos. Acéptalos para seguir con "}
        <strong className="break-all text-texto">{correo}</strong>.
      </p>
      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" className="mt-0.5 size-5 shrink-0" checked={acepta} onChange={(e) => setAcepta(e.target.checked)} required />
        <span>
          Tengo 18 años o más, y leí y acepto el{" "}
          <a className={enlace} href="/privacidad" target="_blank" rel="noopener noreferrer">
            aviso de privacidad
          </a>{" "}
          y los{" "}
          <a className={enlace} href="/terminos" target="_blank" rel="noopener noreferrer">
            términos de uso
          </a>
          .
        </span>
      </label>
      <div className="flex flex-wrap items-center gap-4">
        <Boton type="submit" disabled={enviando || !acepta}>
          {enviando ? "Un momento…" : nueva ? "Crear mi cuenta" : "Aceptar y entrar"}
        </Boton>
        <button type="button" className="text-sm text-tenue underline underline-offset-4 hover:text-texto" disabled={enviando} onClick={() => void mandar("cancelar-registro")}>
          Cancelar
        </button>
      </div>
      {error && <Aviso tono="riesgo">{error}</Aviso>}
    </form>
  );
}

export default function Entrar() {
  const [estado, setEstado] = useState<EstadoAcceso | null>(null);
  const [codigo, setCodigo] = useState("");
  const [contrasena, setContrasena] = useState("");
  const [confirmacion, setConfirmacion] = useState("");
  const [codigoApp, setCodigoApp] = useState("");
  const [conRespaldo, setConRespaldo] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [cuentaBorrada, setCuentaBorrada] = useState(false);

  useEffect(() => {
    pedir<EstadoAcceso>("/api/acceso")
      .then((e) => {
        if (!e.requerido || e.sesion) window.location.replace(destino());
        else {
          setEstado(e);
          // Sin sesión no se conserva la copia local: la siguiente cuenta que entre en este navegador no la hereda.
          if (e.requerido) borrarEstadoLocal();
          setCuentaBorrada(new URLSearchParams(window.location.search).get("cuenta") === "borrada");
          setError(ERRORES[new URLSearchParams(window.location.search).get("error") ?? ""] ?? null);
        }
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : "No pudimos revisar tu acceso."));
  }, []);

  async function enviar(ev: FormEvent) {
    ev.preventDefault();
    if (!estado) return;
    setError(null);
    let datos: Record<string, string>;
    if (estado.segundoPaso) datos = { accion: "segundo-paso", codigo: codigoApp };
    else if (estado.configurado) datos = { accion: "entrar", contrasena };
    else {
      const fuerza = evaluarContrasena(contrasena, window.location.hostname.split(/[.-]/));
      if (!fuerza.valida) return setError(fuerza.problemas[0]);
      if (contrasena !== confirmacion) return setError("Las contraseñas no coinciden.");
      datos = { accion: "crear", codigo, contrasena };
    }
    setEnviando(true);
    try {
      const r = await pedir<{ segundoPaso?: boolean }>("/api/acceso", { method: "POST", body: JSON.stringify(datos) });
      if (r.segundoPaso) {
        setEstado({ ...estado, segundoPaso: true });
        setContrasena("");
        setEnviando(false);
        return;
      }
      // Recarga completa: así la app vuelve a leer tus datos ya con sesión.
      window.location.assign(destino());
    } catch (e) {
      const texto = e instanceof Error ? e.message : "No se pudo entrar.";
      // El segundo paso dura 5 minutos: si venció, de vuelta a la contraseña.
      if (estado.segundoPaso && /venció/.test(texto)) setEstado({ ...estado, segundoPaso: false });
      setError(texto);
      setEnviando(false);
    }
  }

  const crear = estado && !estado.configurado;
  const paso2 = estado?.segundoPaso;
  if (estado?.registro) {
    return (
      <main className="mx-auto flex max-w-md flex-col px-5 py-16">
        <Tarjeta titulo={estado.registro.nueva ? "Crea tu cuenta" : "Antes de seguir"}>
          <Aceptar {...estado.registro} alCancelar={() => setEstado({ ...estado, registro: undefined })} />
        </Tarjeta>
      </main>
    );
  }
  return (
    <main className="mx-auto flex max-w-md flex-col px-5 py-16">
      <Tarjeta titulo={paso2 ? "Verificación en dos pasos" : crear ? "Crea tu contraseña" : "Entrar a EmpleaTech"}>
        {cuentaBorrada && (
          <Aviso tono="ok" className="mb-4">
            Tu cuenta y todos tus datos se borraron. Si instalaste la extensión, quítala de Chrome para borrar lo que guardó en tu navegador.
          </Aviso>
        )}
        {!estado && !error && <p className="text-sm text-tenue">Revisando tu acceso…</p>}
        {estado && paso2 && (
          <form className="space-y-4" onSubmit={(e) => void enviar(e)}>
            <p className="text-sm text-tenue">
              {conRespaldo ? "Escribe uno de tus códigos de respaldo. Cada uno sirve una sola vez." : "Abre tu app de autenticación y escribe el código de 6 dígitos de EmpleaTech."}
            </p>
            <label className="block text-sm">
              <span className="mb-1 block font-medium">{conRespaldo ? "Código de respaldo" : "Código de verificación"}</span>
              <input
                className="campo font-mono"
                value={codigoApp}
                onChange={(e) => setCodigoApp(e.target.value)}
                inputMode={conRespaldo ? "text" : "numeric"}
                autoComplete="one-time-code"
                placeholder={conRespaldo ? "abcde-fghij" : "123456"}
                spellCheck={false}
                autoFocus
                required
              />
            </label>
            <div className="flex flex-wrap items-center gap-3">
              <Boton type="submit" disabled={enviando}>
                {enviando ? "Verificando…" : "Verificar"}
              </Boton>
              <button
                type="button"
                className="text-sm text-tenue underline underline-offset-4 hover:text-texto"
                onClick={() => {
                  setConRespaldo(!conRespaldo);
                  setCodigoApp("");
                  setError(null);
                }}
              >
                {conRespaldo ? "Usar mi app de autenticación" : "Perdí mi teléfono: usar un código de respaldo"}
              </button>
            </div>
          </form>
        )}
        {estado && !paso2 && (
          <form className="space-y-4" onSubmit={(e) => void enviar(e)}>
            {crear && (
              <>
                <p className="text-sm text-tenue">Es la primera vez: usa el código de acceso que te di al publicar la app y elige tu contraseña. Solo tú podrás entrar.</p>
                <label className="block text-sm">
                  <span className="mb-1 block font-medium">Código de acceso</span>
                  <input className="campo" value={codigo} onChange={(e) => setCodigo(e.target.value)} autoComplete="one-time-code" required />
                </label>
              </>
            )}
            <div>
              <label className="block text-sm">
                <span className="mb-1 block font-medium">Contraseña</span>
                <input
                  className="campo"
                  type="password"
                  value={contrasena}
                  onChange={(e) => setContrasena(e.target.value)}
                  autoComplete={crear ? "new-password" : "current-password"}
                  minLength={crear ? 12 : undefined}
                  aria-describedby={crear ? "ayuda-contrasena" : undefined}
                  required
                />
              </label>
              {crear && <Medidor contrasena={contrasena} id="ayuda-contrasena" />}
            </div>
            {crear && (
              <label className="block text-sm">
                <span className="mb-1 block font-medium">Repite la contraseña</span>
                <input className="campo" type="password" value={confirmacion} onChange={(e) => setConfirmacion(e.target.value)} autoComplete="new-password" required />
              </label>
            )}
            <Boton type="submit" disabled={enviando}>
              {enviando ? "Entrando…" : crear ? "Crear y entrar" : "Entrar"}
            </Boton>
          </form>
        )}
        {estado?.google && estado.configurado && !paso2 && (
          <div className="mt-6 border-t border-linea pt-4">
            <p className="mb-3 text-sm text-tenue">¿Primera vez o ya tienes cuenta? Entra con Google.</p>
            {/* Colores y «G» según la guía de marca de Google: fondo blanco en los dos temas. */}
            <a
              className="inline-flex min-h-11 items-center gap-2.5 rounded-md border border-[#747775] bg-white px-3 text-sm font-medium text-[#1f1f1f] hover:bg-[#f2f2f2]"
              href={`/api/acceso/google?volver=${encodeURIComponent(destino())}`}
            >
              <LogoGoogle />
              Entrar con Google
            </a>
          </div>
        )}
        {error && (
          <Aviso tono="riesgo" className="mt-4">
            {error}
          </Aviso>
        )}
      </Tarjeta>
    </main>
  );
}
