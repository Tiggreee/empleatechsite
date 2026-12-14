import { Pool, type PoolClient } from "pg";
import { poolConfig } from "./env";

declare global {
  var __empleatechPool__: Pool | undefined;
}

export function getPool(): Pool {
  if (!globalThis.__empleatechPool__) {
    globalThis.__empleatechPool__ = new Pool(poolConfig());
  }
  return globalThis.__empleatechPool__;
}

/**
 * La única puerta a los datos de un usuario: una transacción con el rol empleatech_app y el perfil fijado. Postgres
 * filtra por Row Level Security, así que ni una consulta sin `where` ve o toca lo de otra persona.
 */
export async function comoUsuario<T>(usuario: string, fn: (client: PoolClient) => Promise<T>): Promise<T> {
  if (!usuario) throw new Error("Falta el usuario.");
  return withTransaction(async (client) => {
    await client.query("set local role empleatech_app");
    await client.query("select set_config('app.perfil', $1, true)", [usuario]);
    return fn(client);
  });
}

/** Una sola consulta como ese usuario. */
export const consulta = (usuario: string, sql: string, params: unknown[]) => comoUsuario(usuario, (client) => client.query(sql, params));

export async function withTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query("begin");
    const result = await fn(client);
    await client.query("commit");
    return result;
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}
