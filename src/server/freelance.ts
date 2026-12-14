import { APP_PROFILE_NAME } from "@/config/app";
import { sanitizarSeguimiento, type SeguimientoFreelance } from "@/core/freelance/freelance";
import { consulta } from "./db";

export async function leerSeguimiento(usuario: string): Promise<SeguimientoFreelance> {
  const { rows } = await consulta(usuario, `select freelance_json from profiles where id = $1`, [usuario]);
  return sanitizarSeguimiento(rows[0]?.freelance_json);
}

export async function guardarSeguimiento(usuario: string, crudo: unknown): Promise<SeguimientoFreelance> {
  const s = sanitizarSeguimiento(crudo);
  await consulta(
    usuario,
    `insert into profiles (id, display_name, freelance_json) values ($1, $2, $3::jsonb)
     on conflict (id) do update set freelance_json = excluded.freelance_json, updated_at = now()`,
    [usuario, APP_PROFILE_NAME, JSON.stringify(s)],
  );
  return s;
}
