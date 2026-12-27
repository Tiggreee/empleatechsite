import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import ComoFunciona from "@/components/ComoFunciona";
import { APP_NAME } from "@/config/app";
import conectar from "../../../extension/tienda/captura-3-conectar.png";
import formulario from "../../../extension/tienda/captura-1-formulario.png";
import propuesta from "../../../extension/tienda/captura-2-propuesta.png";

export const metadata: Metadata = {
  title: "Conoce",
  description: `${APP_NAME}: asistente personal de búsqueda de empleo. Qué hace, cómo se ve y dónde está el código.`,
};

const TIENDA = "https://chromewebstore.google.com/detail/empleatech/lieobaefblcocglmfcgnjlljifnmaclb";
const CODIGO = "https://github.com/Tiggreee/empleatechsite";

const CAPTURAS = [
  { src: formulario, alt: "La extensión llenando un formulario de postulación", pie: "La extensión llena el formulario de la vacante." },
  { src: propuesta, alt: "EmpleaTech con una propuesta lista para copiar, armada con la descripción de un proyecto freelance", pie: "Prepara propuestas freelance para copiar y pegar." },
  { src: conectar, alt: "Pantalla para conectar la extensión con la app", pie: "La extensión se conecta a tu app con un botón." },
];

/** Presentación pública: es lo único de la app que se ve sin sesión, además de la privacidad. */
export default function ConocePage() {
  return (
    <main className="mx-auto max-w-6xl px-5 py-12 sm:py-20">
      <section className="border-b-2 border-texto pb-12">
        <p className="font-mono text-xs uppercase tracking-widest text-tenue">Asistente personal de búsqueda de empleo</p>
        <h1 className="mt-4 max-w-5xl text-5xl font-black leading-[0.88] tracking-[-0.05em] sm:text-7xl lg:text-8xl">
          Menos búsqueda. <span className="text-cian">Más resultados.</span>
        </h1>
        <p className="mt-6 max-w-2xl text-lg text-tenue sm:text-xl">
          Trae vacantes cada día, las compara con tu CV, prepara CV y carta para cada una y llena el formulario con una extensión de Chrome.
        </p>
        <p lang="en" className="mt-4 max-w-2xl text-tenue">
          A personal job-search assistant: it matches postings against your CV, drafts tailored documents and fills application forms through a Chrome
          extension. The interface is in Spanish.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <a href={TIENDA} className="boton">
            Ver la extensión en Chrome Web Store
          </a>
          <a href={CODIGO} className="boton boton-sec">
            Código en GitHub
          </a>
        </div>
      </section>

      <section aria-labelledby="pantallas" className="mt-12">
        <h2 id="pantallas" className="font-mono text-xs uppercase tracking-widest text-tenue">
          Así se ve (datos de ejemplo)
        </h2>
        <div className="mt-4 grid gap-8 lg:grid-cols-2">
          {CAPTURAS.map((c, i) => (
            <figure key={c.pie} className={i === 0 ? "lg:col-span-2" : undefined}>
              <Image src={c.src} alt={c.alt} className="h-auto w-full border-2 border-texto" sizes="(min-width: 1024px) 1100px, 100vw" priority={i === 0} />
              <figcaption className="mt-2 text-sm text-tenue">{c.pie}</figcaption>
            </figure>
          ))}
        </div>
      </section>

      <ComoFunciona />

      <section aria-labelledby="limites" className="mt-12">
        <h2 id="limites" className="font-mono text-xs uppercase tracking-widest text-tenue">
          Límites
        </h2>
        <ul className="mt-4 list-disc space-y-2 pl-5 text-tenue">
          <li>Envía con tu aprobación; el envío automático se activa aparte y tiene un tope de 10 por día.</li>
          <li>No inventa experiencia: CV y carta salen solo de lo que está en tu CV.</li>
          <li>
            Esta instalación es de uso personal y pide contraseña. Qué datos usa está en{" "}
            <Link href="/privacidad" className="font-semibold text-texto underline underline-offset-4">
              Privacidad
            </Link>
            .
          </li>
        </ul>
      </section>
    </main>
  );
}
