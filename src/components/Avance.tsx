import { META_POSTULACIONES } from "@/core/seguimiento/seguimiento";
import { Tarjeta } from "@/ui/ui";

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

/**
 * El conteo rumbo a las primeras 100 postulaciones. Mientras se junta esa muestra solo se enseña lo que ya se logró:
 * los porcentajes con pocos envíos no dicen nada y desaniman.
 */
export default function Avance({ enviadas, entrevistas, ofertas, className }: { enviadas: number; entrevistas: number; ofertas: number; className?: string }) {
  const logros = [
    ...(entrevistas ? [plural(entrevistas, "entrevista", "entrevistas")] : []),
    ...(ofertas ? [plural(ofertas, "oferta", "ofertas")] : []),
  ];
  return (
    <Tarjeta titulo={`Tus primeras ${META_POSTULACIONES}`} className={className}>
      <p className="text-4xl font-black tracking-tight tabular-nums">
        {enviadas} <span className="text-lg font-semibold text-tenue">de {META_POSTULACIONES} postulaciones enviadas</span>
      </p>
      <div className="mt-3 h-2 w-full bg-superficie" role="progressbar" aria-label={`Avance a tus primeras ${META_POSTULACIONES} postulaciones`} aria-valuemin={0} aria-valuemax={META_POSTULACIONES} aria-valuenow={enviadas}>
        <div className="h-full bg-naranja" style={{ width: `${(enviadas / META_POSTULACIONES) * 100}%` }} />
      </div>
      {logros.length > 0 && <p className="mt-3 text-lg font-semibold text-ok">Ya lograste {logros.join(" y ")}.</p>}
      <p className="mt-2 text-xs text-tenue">Al llegar a {META_POSTULACIONES} verás tus resultados completos, con porcentajes. Cuando te llamen a entrevista, márcalo en Postulaciones.</p>
    </Tarjeta>
  );
}
