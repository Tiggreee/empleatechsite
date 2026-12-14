-- Cuentas que entran con Google. El dueño sigue en `acceso` (contraseña y verificación en dos pasos).
-- empleatech_app no tiene permisos sobre esta tabla (ver db/permisos.sql).
create table if not exists usuarios (
  id text primary key,
  google_sub text not null unique,
  correo text not null,
  sello text not null unique,
  creado_en timestamptz not null default now(),
  ultimo_acceso timestamptz not null default now()
);
