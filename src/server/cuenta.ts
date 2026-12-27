import { randomBytes } from "node:crypto";
import { APP_PROFILE_ID, VERSION_LEGAL } from "@/config/app";
import { getPool, withTransaction } from "./db";
import { cupoDeCuentas } from "./cupo";

/**
 * Tu cuenta cuando EmpleaTech vive en internet: una sola fila (una sola persona). Guarda el hash de la contraseña, el
 * sello de las sesiones y la verificación en dos pasos.
 */

export interface Cuenta {
  hash: string;
  sello: string;
  /** Secreto TOTP cifrado (ver server/totp); existe desde que empiezas a activar la verificación en dos pasos. */
  totpSecreto: string | null;
  totpActivo: boolean;
  totpUltimoPaso: number | null;
  /** Huellas de los códigos de respaldo que no has usado. */
  codigosRespaldo: string[];
}

const nuevoSello = () => randomBytes(16).toString("hex");

export async function leerCuenta(): Promise<Cuenta | null> {
  const { rows } = await getPool().query(
    `select hash, sello, totp_secreto, totp_activo, totp_ultimo_paso, codigos_respaldo from acceso where id = 1`,
  );
  const f = rows[0];
  if (!f) return null;
  return {
    hash: f.hash,
    sello: f.sello,
    totpSecreto: f.totp_secreto,
    totpActivo: f.totp_activo,
    totpUltimoPaso: f.totp_ultimo_paso === null ? null : Number(f.totp_ultimo_paso),
    codigosRespaldo: f.codigos_respaldo ?? [],
  };
}

/** Crea la cuenta si no existe (nadie puede «crear» una encima de la tuya). Devuelve el sello, o null si ya había. */
export async function crearCuenta(hash: string): Promise<string | null> {
  const sello = nuevoSello();
  const { rowCount } = await getPool().query(`insert into acceso (id, hash, sello) values (1, $1, $2) on conflict (id) do nothing`, [hash, sello]);
  return rowCount ? sello : null;
}

async function conSelloNuevo(sql: string, params: unknown[]): Promise<string> {
  const sello = nuevoSello();
  const { rowCount } = await getPool().query(sql, [sello, ...params]);
  if (!rowCount) throw new Error("No hay cuenta que actualizar.");
  return sello;
}

/** Contraseña nueva: cierra todas las demás sesiones y desconecta la extensión. */
export const cambiarHash = (hash: string) => conSelloNuevo(`update acceso set sello = $1, hash = $2, actualizado_en = now() where id = 1`, [hash]);

/** «Cerrar sesión en todos lados». */
export const renovarSello = () => conSelloNuevo(`update acceso set sello = $1, actualizado_en = now() where id = 1`, []);

/** Primer paso para activar la verificación: guarda el secreto (cifrado) pero todavía no lo exige. */
export async function guardarTotpPendiente(secretoCifrado: string): Promise<void> {
  await getPool().query(`update acceso set totp_secreto = $1, totp_activo = false, totp_ultimo_paso = null where id = 1 and not totp_activo`, [secretoCifrado]);
}

/** Ya probaste un código: desde ahora se exige. Cierra las demás sesiones. */
export const activarTotp = (paso: number, huellas: string[]) =>
  conSelloNuevo(
    `update acceso set sello = $1, totp_activo = true, totp_ultimo_paso = $2, codigos_respaldo = $3, actualizado_en = now()
      where id = 1 and totp_secreto is not null and not totp_activo`,
    [paso, huellas],
  );

export const desactivarTotp = () =>
  conSelloNuevo(
    `update acceso set sello = $1, totp_secreto = null, totp_activo = false, totp_ultimo_paso = null, codigos_respaldo = '{}', actualizado_en = now()
      where id = 1`,
    [],
  );

/**
 * Marca un código TOTP como usado. Es atómico: si dos peticiones traen el mismo código a la vez, solo una pasa.
 * Devuelve si se pudo (false = ya se había usado ese código o uno posterior).
 */
export async function usarPasoTotp(paso: number): Promise<boolean> {
  const { rowCount } = await getPool().query(
    `update acceso set totp_ultimo_paso = $1 where id = 1 and totp_activo and (totp_ultimo_paso is null or totp_ultimo_paso < $1)`,
    [paso],
  );
  return (rowCount ?? 0) > 0;
}

/** Gasta un código de respaldo (atómico). Devuelve cuántos quedan, o null si no era válido o ya se había usado. */
export async function gastarCodigoRespaldo(huella: string): Promise<number | null> {
  const { rows } = await getPool().query(
    `update acceso set codigos_respaldo = array_remove(codigos_respaldo, $1)
      where id = 1 and totp_activo and $1 = any(codigos_respaldo)
      returning cardinality(codigos_respaldo) as quedan`,
    [huella],
  );
  return rows[0] ? Number(rows[0].quedan) : null;
}

export async function reemplazarCodigosRespaldo(huellas: string[]): Promise<void> {
  await getPool().query(`update acceso set codigos_respaldo = $1 where id = 1 and totp_activo`, [huellas]);
}

/**
 * De quién es el sello de un token: del dueño (su fila en acceso) o de una cuenta de Google. null si ya no vale. Se
 * consulta en cada petición: cerrar sesión en todos lados, cambiar la contraseña o borrar la cuenta expulsa al instante
 * en cualquier instancia.
 */
export async function usuarioDeSello(sello: string): Promise<string | null> {
  const dueno = await getPool().query(`select sello from acceso where id = 1`);
  if (dueno.rows[0]?.sello === sello) return APP_PROFILE_ID;
  const { rows } = await getPool().query(`select id from usuarios where sello = $1`, [sello]);
  return (rows[0]?.id as string | undefined) ?? null;
}

export const selloVale = async (sello: string) => (await usuarioDeSello(sello)) !== null;

export type EntradaGoogle = { tipo: "dentro"; sello: string } | { tipo: "aceptar"; nueva: boolean } | { tipo: "cupo" };

/**
 * Alguien volvió de Google. Entra directo solo si ya tiene cuenta y aceptó la versión vigente del aviso y los términos; si
 * no, primero acepta (ver aceptarYEntrar). Aquí no se crea ninguna cuenta: sin su aceptación no se guarda nada suyo.
 */
export async function entrarConGoogle(googleSub: string, correo: string, cupo = cupoDeCuentas()): Promise<EntradaGoogle> {
  const { rows } = await getPool().query(
    `update usuarios set correo = $2, ultimo_acceso = now() where google_sub = $1 and acepto_version = $3 returning sello`,
    [googleSub, correo, VERSION_LEGAL],
  );
  if (rows[0]) return { tipo: "dentro", sello: rows[0].sello as string };
  const { rows: cuenta } = await getPool().query(
    `select exists (select 1 from usuarios where google_sub = $1) as existe, (select count(*)::int from usuarios) as total`,
    [googleSub],
  );
  if (cuenta[0].existe) return { tipo: "aceptar", nueva: false };
  return cuenta[0].total < cupo ? { tipo: "aceptar", nueva: true } : { tipo: "cupo" };
}

/**
 * Aceptó: se guarda qué versión y cuándo, y se crea su cuenta si es nueva. Devuelve el sello de la sesión, o null si es
 * alguien nuevo y ya no hay lugar.
 */
export async function aceptarYEntrar(googleSub: string, correo: string, cupo = cupoDeCuentas()): Promise<string | null> {
  return withTransaction(async (cliente) => {
    // Una alta a la vez: dos registros simultáneos no pueden pasarse del cupo.
    await cliente.query("select pg_advisory_xact_lock(hashtext('empleatech.usuarios'))");
    let { rows } = await cliente.query(
      `update usuarios set correo = $2, ultimo_acceso = now(), acepto_version = $3, acepto_en = now() where google_sub = $1 returning sello`,
      [googleSub, correo, VERSION_LEGAL],
    );
    if (!rows.length) {
      ({ rows } = await cliente.query(
        `insert into usuarios (id, google_sub, correo, sello, acepto_version, acepto_en)
          select $1, $2, $3, $4, $5, now() where (select count(*) from usuarios) < $6 returning sello`,
        [`g-${randomBytes(12).toString("hex")}`, googleSub, correo, nuevoSello(), VERSION_LEGAL, cupo],
      ));
    }
    return (rows[0]?.sello as string | undefined) ?? null;
  });
}

/**
 * Borra una cuenta de Google por completo: su perfil (y en cascada CVs, vacantes, postulaciones y respuestas) y su correo
 * e identificador de Google. Su sesión y su extensión dejan de servir en ese momento. No se puede deshacer.
 */
export async function borrarCuenta(id: string): Promise<void> {
  if (id === APP_PROFILE_ID) throw new Error("La cuenta del dueño no se borra desde aquí.");
  await withTransaction(async (cliente) => {
    // Primero el acceso: desde aquí ninguna petición nueva entra con esa cuenta.
    await cliente.query(`delete from usuarios where id = $1`, [id]);
    await cliente.query(`delete from profiles where id = $1`, [id]);
  });
}

/** «Cerrar sesión en todos lados» para una cuenta de Google. */
export async function renovarSelloInvitado(id: string): Promise<string> {
  const sello = nuevoSello();
  const { rowCount } = await getPool().query(`update usuarios set sello = $1 where id = $2`, [sello, id]);
  if (!rowCount) throw new Error("No hay cuenta que actualizar.");
  return sello;
}

/** Para la búsqueda diaria: las cuentas de Google, de la que entró más reciente a la que menos. */
export async function invitadosConCuenta(): Promise<string[]> {
  return (await correosDeInvitados()).map((f) => f.usuario);
}

/** Para el correo de la noche: cada cuenta de Google con su correo, de la que entró más reciente a la que menos. */
export async function correosDeInvitados(): Promise<{ usuario: string; correo: string }[]> {
  const { rows } = await getPool().query(`select id, correo from usuarios order by ultimo_acceso desc`);
  return rows.map((f) => ({ usuario: f.id as string, correo: f.correo as string }));
}
