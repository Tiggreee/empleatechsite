-- Aislamiento entre usuarios. Dos capas:
--  1. Los ids son únicos por perfil, no en toda la tabla, y las referencias no pueden cruzar de un perfil a otro.
--  2. Row Level Security: con el rol empleatech_app solo existen las filas del perfil fijado en app.perfil
--     (ver server/db, comoUsuario). El rol y sus permisos están en db/permisos.sql.

alter table radar_flags add column if not exists profile_id text;
update radar_flags f set profile_id = a.profile_id from analysis_results a where a.id = f.analysis_result_id and f.profile_id is null;
alter table radar_flags alter column profile_id set not null;

alter table job_postings drop constraint job_postings_cv_id_fkey;
alter table analysis_results drop constraint analysis_results_job_posting_id_fkey, drop constraint analysis_results_cv_id_fkey;
alter table tracker_entries drop constraint tracker_entries_job_posting_id_fkey, drop constraint tracker_entries_analysis_result_id_fkey;
alter table radar_flags drop constraint radar_flags_analysis_result_id_fkey;

alter table cvs drop constraint cvs_pkey, add primary key (profile_id, id);
alter table job_postings drop constraint job_postings_pkey, add primary key (profile_id, id);
alter table analysis_results drop constraint analysis_results_pkey, add primary key (profile_id, id);
alter table tracker_entries drop constraint tracker_entries_pkey, add primary key (profile_id, id);

alter table job_postings
  add foreign key (profile_id, cv_id) references cvs (profile_id, id) on delete set null (cv_id);
alter table analysis_results
  add foreign key (profile_id, job_posting_id) references job_postings (profile_id, id) on delete cascade,
  add foreign key (profile_id, cv_id) references cvs (profile_id, id) on delete set null (cv_id);
alter table tracker_entries
  add foreign key (profile_id, job_posting_id) references job_postings (profile_id, id) on delete set null (job_posting_id),
  add foreign key (profile_id, analysis_result_id) references analysis_results (profile_id, id) on delete set null (analysis_result_id);
alter table radar_flags
  add foreign key (profile_id, analysis_result_id) references analysis_results (profile_id, id) on delete cascade;

alter table profiles enable row level security;
create policy solo_su_perfil on profiles using (id = current_setting('app.perfil', true)) with check (id = current_setting('app.perfil', true));

do $$
declare t text;
begin
  foreach t in array array['cvs', 'job_postings', 'analysis_results', 'tracker_entries', 'radar_flags', 'vacantes', 'consultas_fuente'] loop
    execute format('alter table %I enable row level security', t);
    execute format(
      'create policy solo_su_perfil on %I using (profile_id = current_setting(''app.perfil'', true)) with check (profile_id = current_setting(''app.perfil'', true))', t);
  end loop;
end $$;
