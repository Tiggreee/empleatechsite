import type { MetadataRoute } from "next";
import { SITIO } from "@/content/sitio";

export default function sitemap(): MetadataRoute.Sitemap {
  if (process.env.EMPLEATECH_AUTH === "1") {
    return [
      { url: `${SITIO}/conoce`, changeFrequency: "monthly", priority: 1 },
      { url: `${SITIO}/privacidad`, changeFrequency: "yearly", priority: 0.3 },
      { url: `${SITIO}/terminos`, changeFrequency: "yearly", priority: 0.3 },
    ];
  }
  return [
    { url: `${SITIO}/`, changeFrequency: "monthly", priority: 1 },
    { url: `${SITIO}/inteligencia`, changeFrequency: "monthly", priority: 0.6 },
  ];
}

