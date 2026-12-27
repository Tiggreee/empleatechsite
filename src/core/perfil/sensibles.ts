import { prep } from "../analisis/texto";

/**
 * Datos sensibles que un formulario puede preguntar (género, etnia, discapacidad, salud, religión, edad, antecedentes…).
 * EmpleaTech no los guarda ni los aprende: se eligen «prefiero no decir» o los contestas tú en cada formulario.
 * La migración 013 borra con estas mismas palabras lo que ya estaba guardado.
 */
const PREGUNTA =
  /\b(gender|genero|sex|sexo|transgender|pronouns?|pronombres?|sexual|lgbt\w*|race|racial|raza|ethnic\w*|etnia|etnic[oa]|hispanic|latin[oax]|disabilit\w*|disabled|discapaci\w*|veteran\w*|military status|religio\w*|indigen\w*|embaraz\w*|pregnan\w*|marital|estado civil|medical|medic[oa]|salud|health condition|sindicat\w*|union member\w*|date of birth|birth ?date|birthday|fecha de nacimiento|how old|your age|edad|criminal\w*|antecedentes penales)\b/;

/** Opciones que delatan la pregunta aunque su etiqueta no lo diga («Selecciona una»). */
const RESPUESTA =
  /\b(transgender|non ?binary|no binari[oa]|hispanic|latin[oax]|disabilit\w*|discapaci\w*|veteran\w*)\b|^(male|female|man|woman|hombre|mujer|masculino|femenino)$/;

/** Un texto más largo es una respuesta abierta, no una opción. */
const MAX_OPCION = 200;

const plano = (s: string) =>
  prep(s)
    .folded.replace(/[^a-z0-9]+/g, " ")
    .trim();

export function esSensible(etiqueta: string, valor = ""): boolean {
  return PREGUNTA.test(plano(etiqueta)) || (valor.length <= MAX_OPCION && RESPUESTA.test(plano(valor)));
}
