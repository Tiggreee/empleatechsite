import type { ReactNode } from "react";
import { PASOS } from "@/content/pasos";

export default function ComoFunciona({ children }: { children?: ReactNode }) {
  return (
    <section aria-labelledby="como" className="mt-12">
      <h2 id="como" className="font-mono text-xs uppercase tracking-widest text-tenue">
        Cómo funciona
      </h2>
      <ol className="mt-4 border-t border-texto">
        {PASOS.map((p, i) => (
          <li key={p.t} className="grid grid-cols-[4rem_minmax(0,1fr)] gap-4 border-b border-texto py-6 sm:grid-cols-[6rem_minmax(0,18rem)_minmax(0,1fr)] sm:gap-8">
            <span aria-hidden="true" className="contorno text-5xl font-black leading-[0.8] tracking-[-0.05em] sm:text-6xl">
              {String(i + 1).padStart(2, "0")}
            </span>
            <h3 className="text-2xl font-extrabold tracking-tight">{p.t}</h3>
            <p className="col-start-2 text-tenue sm:col-start-auto sm:text-lg">{p.d}</p>
          </li>
        ))}
      </ol>
      {children}
    </section>
  );
}
