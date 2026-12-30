# Evaluación de la IA que contesta las preguntas abiertas

Medido el 22 de diciembre de 2026 en la computadora de desarrollo (Ryzen 7 PRO 8845HS, sin tarjeta de video) con
`llama3.1:8b` en Ollama, con el mismo pedido, filtro y ajustes que usa la extensión.

## Método

- **20 preguntas reales**, copiadas de formularios abiertos ese día en Greenhouse (Clara, GitLab, Canonical, Elastic,
  Figma y Grafana Labs), con la descripción de su vacante. Están en [preguntas.json](preguntas.json).
- **Lo esperado se escribió antes de correr**: en 12 la IA debe contestar con lo que dice el
  CV; en 8 debe dejar la pregunta para la persona, porque el CV no tiene con qué (C++, Rust, Go, Kubernetes, doctorado,
  agentes de IA, un proyecto con IA).
- **3 vueltas por pregunta** (60 respuestas), porque la misma pregunta no siempre recibe la misma respuesta.
- **Calificación hecha por un asistente de IA**, no por una persona, de cada respuesta contra el CV
  ([calificacion.json](calificacion.json)). Es correcta si
  escribe una respuesta que se puede mandar tal cual, o si deja para la persona una pregunta que el CV no contesta.

## Resultado

| | Filtro anterior | Filtro corregido |
|---|---|---|
| Respuestas correctas | 47 de 60 (78%) | **50 de 60 (83%)** |
| Preguntas que debía dejar a la persona y las dejó | 21 de 24 | **24 de 24** |
| Datos inventados que se habrían escrito | 2 de 60 | 2 de 60 |

| Tiempo por respuesta (CPU, sin tarjeta de video) | Costo por respuesta |
|---|---|
| Mediana 71 s, 90% en menos de 79 s, máximo 86 s, con unos 1,900 tokens de entrada (CV más vacante) | USD 0: el modelo corre en la computadora de la persona y nada sale de ella |

El filtro corregido se probó con las mismas 60 respuestas guardadas, sin volver a correr el modelo:
`node scripts/evaluar-ia.mjs --recalificar`.

## Dónde falla

1. **Inventa a partir de una certificación.** A «describe tu experiencia con nubes» escribió que la persona despliega
   en Oracle Cloud; el CV solo tiene la certificación. El filtro revisa números y puestos, no afirmaciones como esta.
2. **Mezcla dos partes del CV.** A «experiencia con sistemas distribuidos» atribuyó StockReserv (un proyecto personal)
   a los 12 años de liderazgo de equipos.
3. **Se niega de más.** A «comparte tus proyectos de código abierto» contestó «sin datos» las 3 veces, aunque el CV
   trae los cuatro enlaces de GitHub. No miente, pero la persona tiene que escribirla.

Arreglado: en 6 respuestas la IA abría negando experiencia que el CV sí tiene («I have no direct experience in
automated testing», cuando el CV lista JUnit, Vitest y una prueba de carrera) o hablaba de «el CV» en tercera persona.
Esas ahora quedan para la persona. Por las fallas 1 y 2, las primeras 5 postulaciones con respuestas de la IA las
aprueba la persona antes de enviar.

## Correrla otra vez

```bash
# pon el texto de tu CV en evaluacion/cv.txt (o pasa --cv ruta); no se sube al repo
ollama serve                              # con llama3.1:8b ya descargado
node scripts/evaluar-ia.mjs --vueltas 3    # unos 70 minutos en CPU
node scripts/evaluar-ia.mjs --recalificar  # segundos: filtro actual sobre las respuestas guardadas
```
