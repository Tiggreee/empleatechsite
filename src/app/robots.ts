import type { MetadataRoute } from "next";
import { RUTAS_SIN_BUSCADORES } from "@/config/rutas";
import { SITIO } from "@/content/sitio";

/** Todos los buscadores entran por igual; estos van por nombre para que el permiso sea explícito. */
const BUSCADORES = ["*", "Googlebot", "Bingbot", "GPTBot", "ClaudeBot", "PerplexityBot"];

export default function robots(): MetadataRoute.Robots {
  // La raíz, los estilos y la imagen para compartir quedan abiertos: sin ellos un buscador no puede leer /conoce completa.
  const disallow = process.env.EMPLEATECH_AUTH === "1" ? RUTAS_SIN_BUSCADORES : ["/panel", "/analizar", "/cv", "/postulaciones"];
  return {
    rules: { userAgent: BUSCADORES, allow: "/", disallow },
    sitemap: `${SITIO}/sitemap.xml`,
  };
}
