-- 1. Datos sensibles: se borran los que ya estaban guardados (ver src/core/perfil/sensibles.ts, mismas palabras).
update profiles set respuestas_json = respuestas_json - 'diversidad' where respuestas_json ? 'diversidad';

update profiles p set aprendidas_json = coalesce(
  (select jsonb_object_agg(e.key, e.value) from jsonb_each_text(p.aprendidas_json) e
    where e.key !~* '\y(gender|genero|sex|sexo|transgender|pronouns?|pronombres?|sexual|lgbt\w*|race|racial|raza|ethnic\w*|etnia|etnic[oa]|hispanic|latin[oax]|disabilit\w*|disabled|discapaci\w*|veteran\w*|military status|religio\w*|indigen\w*|embaraz\w*|pregnan\w*|marital|estado civil|medical|medic[oa]|salud|health condition|sindicat\w*|union member\w*|date of birth|birth ?date|birthday|fecha de nacimiento|how old|your age|edad|criminal\w*|antecedentes penales)\y'
      and not (length(e.value) <= 200 and e.value ~* '\y(transgender|non.?binary|no binari[oa]|hispanic|latin[oax]|disabilit\w*|discapaci\w*|veteran\w*)\y|^\s*(male|female|man|woman|hombre|mujer|masculino|femenino)\s*$')),
  '{}'::jsonb)
where jsonb_typeof(aprendidas_json) = 'object' and aprendidas_json <> '{}'::jsonb;

-- 2. Consentimiento: qué versión del aviso de privacidad y los términos aceptó cada cuenta de Google, y cuándo.
alter table usuarios add column if not exists acepto_version text;
alter table usuarios add column if not exists acepto_en timestamptz;
