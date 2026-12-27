import type { Metadata } from "next";
import { APP_NAME, FECHA_LEGAL, RESPONSABLE } from "@/config/app";

export const metadata: Metadata = {
  title: "Términos de uso",
  description: `Condiciones para usar ${APP_NAME} y su extensión de Chrome: qué hace, qué no garantiza y quién responde por cada postulación.`,
};

function Seccion({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section className="border-t-2 border-texto py-6">
      <h2 className="text-2xl font-black tracking-tight">{titulo}</h2>
      <div className="mt-3 space-y-3 text-tenue">{children}</div>
    </section>
  );
}

/** Términos de uso públicos. Se leen sin iniciar sesión, igual que la privacidad. */
export default function TerminosPage() {
  return (
    <main className="mx-auto max-w-3xl px-5 py-10">
      <p className="font-mono text-xs uppercase tracking-widest text-tenue">Actualizados el {FECHA_LEGAL}</p>
      <h1 className="mt-3 text-5xl font-black leading-[0.9] tracking-[-0.04em]">Términos de uso</h1>
      <p className="mt-4 text-lg text-tenue">
        {APP_NAME} es un asistente personal de búsqueda de empleo que ofrece {RESPONSABLE.nombre} ({RESPONSABLE.lugar}). Al usar la app o su extensión aceptas
        estos términos y el{" "}
        <a href="/privacidad" className="font-semibold text-texto underline underline-offset-4">
          aviso de privacidad
        </a>
        .
      </p>

      <Seccion titulo="Qué hace">
        <p>
          Busca vacantes, las ordena contra tu CV, te avisa de ofertas riesgosas, prepara tu CV y tu carta para cada vacante y llena formularios de postulación
          con tu perfil. También arma propuestas freelance que tú copias y pegas. Envía formularios solo en Greenhouse, Lever y Ashby: las primeras 5 veces con tu aprobación, después sola únicamente
          si tú lo activas, con un máximo de 10 al día.
        </p>
      </Seccion>

      <Seccion titulo="Quién puede usarlo">
        <p>Personas de 18 años o más. Al crear tu cuenta confirmas tu edad y aceptas estos términos y el aviso de privacidad.</p>
      </Seccion>

      <Seccion titulo="Tu responsabilidad">
        <ul className="list-disc space-y-1 pl-5">
          <li>Lo que se envía sale con tu nombre: tú respondes por que tu CV y tus respuestas sean ciertos.</li>
          <li>
            Las respuestas que escribe la IA pueden equivocarse. Por eso las primeras postulaciones con IA las apruebas tú; revisa lo que se va a enviar y apaga el
            envío automático si no estás de acuerdo con algo.
          </li>
          <li>
            Cada portal de empleo o de proyectos tiene sus propias reglas. Úsalo respetándolas: {APP_NAME} no resuelve captchas, no acepta términos por ti y
            su extensión no funciona en Workana, Upwork ni Freelancer.com: ahí la propuesta la pegas y la envías tú.
          </li>
          <li>Cuida tu cuenta: no compartas tu acceso. Si ves algo raro, cierra sesión en todos lados desde la app.</li>
        </ul>
      </Seccion>

      <Seccion titulo="Lo que no se garantiza">
        <p>
          {APP_NAME} no garantiza entrevistas ni empleo, ni que una vacante siga abierta o sea legítima: las alertas de riesgo ayudan, pero no sustituyen tu
          criterio. Las vacantes y sus datos vienen de sitios de terceros. El servicio se ofrece tal como está y puede cambiar, pausarse o dejar de ofrecerse; si eso
          pasa, podrás exportar o borrar tus datos.
        </p>
        <p>
          En la medida que la ley lo permita, {RESPONSABLE.nombre} no responde por daños indirectos ni por decisiones que tomen las empresas o los portales sobre
          tus postulaciones.
        </p>
      </Seccion>

      <Seccion titulo="Uso permitido">
        <p>
          No se permite usar {APP_NAME} para enviar información falsa, suplantar a otra persona, saltarse los límites de envío ni para atacar o
          sobrecargar la app o los sitios de terceros. Una cuenta que lo haga puede suspenderse.
        </p>
      </Seccion>

      <Seccion titulo="Cambios, ley y contacto">
        <p>Si estos términos cambian, la nueva versión se publica en esta página con su fecha arriba.</p>
        <p>Se rigen por las leyes de México; cualquier controversia se resuelve ante los tribunales competentes de Morelia, Michoacán.</p>
        <p>
          Dudas:{" "}
          <a href={`mailto:${RESPONSABLE.correo}`} className="font-semibold text-texto underline underline-offset-4">
            {RESPONSABLE.correo}
          </a>
          .
        </p>
      </Seccion>
    </main>
  );
}
