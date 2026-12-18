-- Bitácora de envíos de la extensión: cómo salió cada postulación (sola, aprobada o a mano, con o sin IA) y cuáles se
-- trabaron. Alimenta el correo diario. Vive en el perfil, así que ya está bajo su Row Level Security.
alter table profiles add column if not exists bitacora_json jsonb not null default '[]'::jsonb;
