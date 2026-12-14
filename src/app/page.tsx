import Link from "next/link";
import ComoFunciona from "@/components/ComoFunciona";
import TuCvListo from "@/features/inicio/TuCvListo";

export default function Inicio() {
  return (
    <main className="mx-auto max-w-6xl px-5 py-12 sm:py-20">
      <section className="border-b-2 border-texto pb-12">
        <p className="font-mono text-xs uppercase tracking-widest text-tenue">Asistente personal de búsqueda de empleo</p>
        <h1 className="mt-4 max-w-5xl text-5xl font-black leading-[0.88] tracking-[-0.05em] sm:text-7xl lg:text-8xl">
          Menos búsqueda. <span className="text-cian">Más resultados.</span>
        </h1>
        <p className="mt-6 max-w-2xl text-lg text-tenue sm:text-xl">
          Cada mañana tienes las vacantes que mejor encajan con tu CV, cada una con su CV y su carta listos, y la extensión postula las que estén completas.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link href="/hoy" className="boton">
            Ver mis vacantes de hoy →
          </Link>
          <Link href="/analizar" className="boton boton-sec">
            Analizar una oferta
          </Link>
        </div>
        <TuCvListo />
      </section>

      <ComoFunciona>
        <p className="mt-8 text-sm text-tenue">
          ¿Qué hace distinto a otras herramientas? Está en{" "}
          <Link href="/inteligencia" className="font-semibold text-texto underline underline-offset-4">
            Inteligencia
          </Link>
          .
        </p>
      </ComoFunciona>
    </main>
  );
}
