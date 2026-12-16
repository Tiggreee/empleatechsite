import type { MetadataRoute } from "next";
import { SITIO } from "@/content/sitio";

export default function robots(): MetadataRoute.Robots {
  return {
    // En internet la app es privada (con contraseña): solo se indexan la presentación, la privacidad y los términos.
    rules: process.env.EMPLEATECH_AUTH === "1" ? { userAgent: "*", allow: ["/conoce", "/privacidad", "/terminos"], disallow: "/" } : { userAgent: "*", allow: "/", disallow: ["/panel", "/analizar", "/cv", "/postulaciones"] },
    sitemap: `${SITIO}/sitemap.xml`,
  };
}
