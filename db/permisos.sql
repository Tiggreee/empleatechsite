-- Se ejecuta después de cada migración y de cada restauración (es repetible).
-- empleatech_app: el rol con el que se lee y escribe lo de cada usuario. No entra por sí solo, no se salta RLS y no
-- tiene acceso a contraseñas (acceso) ni al límite de intentos (intentos_acceso).
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'empleatech_app') then
    create role empleatech_app nologin nosuperuser nocreatedb nocreaterole nobypassrls;
  end if;
  execute format('grant empleatech_app to %I', current_user);
end $$;

grant usage on schema public to empleatech_app;
grant select, insert, update, delete
  on profiles, cvs, job_postings, analysis_results, tracker_entries, radar_flags, vacantes, consultas_fuente
  to empleatech_app;
grant usage on sequence radar_flags_id_seq to empleatech_app;
