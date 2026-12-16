import type { Metadata } from "next";
import { APP_NAME } from "@/config/app";

export const metadata: Metadata = {
  title: "Términos del servicio",
  description: `Términos del servicio de ${APP_NAME} y su extensión de Chrome: descripción, uso aceptable, cuentas, responsabilidad, terminación y ley aplicable.`,
};

const ACTUALIZADA = "15 de diciembre de 2026";

function Seccion({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section className="border-t-2 border-texto py-6">
      <h2 className="text-2xl font-black tracking-tight">{titulo}</h2>
      <div className="mt-3 space-y-3 text-tenue">{children}</div>
    </section>
  );
}

/** Términos del servicio públicos. Se leen sin iniciar sesión. Lo marcado [REVISAR CON ABOGADO] depende de criterio legal. */
export default function TerminosPage() {
  return (
    <main className="mx-auto max-w-3xl px-5 py-10">
      <p className="font-mono text-xs uppercase tracking-widest text-tenue">Actualizados el {ACTUALIZADA}</p>
      <h1 className="mt-3 text-5xl font-black leading-[0.9] tracking-[-0.04em]">Términos del servicio</h1>
      <p className="mt-4 text-lg text-tenue">
        Estos términos regulan el uso de {APP_NAME} (el sitio empleatech.site) y de su extensión de Chrome. Al entrar con Google, conectar la extensión o usar el
        servicio, aceptas estos términos. Si no estás de acuerdo, no uses el servicio. El tratamiento de tus datos personales se describe en el{" "}
        <a href="/privacidad" className="text-texto underline underline-offset-4">
          aviso de privacidad
        </a>
        . Este texto es un borrador pendiente de revisión jurídica [REVISAR CON ABOGADO].
      </p>

      <Seccion titulo="Quién ofrece el servicio">
        <p>
          Prestador: [COMPLETAR: nombre completo o razón social de quien opera {APP_NAME}]. Domicilio: [COMPLETAR: domicilio] [REVISAR CON ABOGADO]. Contacto:
          [COMPLETAR: correo de contacto].
        </p>
      </Seccion>

      <Seccion titulo="Descripción del servicio">
        <p>
          {APP_NAME} es un asistente personal de búsqueda de empleo. Analiza el CV que cargas, busca cada día vacantes y proyectos freelance publicados por terceros,
          los puntúa contra tu perfil, señala riesgos, prepara un CV y una carta para cada vacante, registra tus postulaciones y, mediante su extensión de Chrome, llena
          formularios de postulación (Greenhouse, Lever, Ashby) y propuestas freelance (Workana, Upwork, Freelancer.com). La extensión puede enviar formularios
          completos de Greenhouse, Lever y Ashby: las primeras 5 veces con tu aprobación y después de forma automática solo si tú lo activas, con un máximo de 10 al día.
        </p>
        <p>
          El servicio se ofrece en etapa de acceso limitado: el número de cuentas tiene un cupo y puede cerrarse o modificarse en cualquier momento, sin que ello genere
          derecho alguno a obtener o conservar una cuenta. El servicio se presta tal como está y puede cambiar, interrumpirse o retirarse.
        </p>
      </Seccion>

      <Seccion titulo="Naturaleza de los resultados">
        <ul className="list-disc space-y-1 pl-5">
          <li>
            Las puntuaciones, señales de riesgo, textos de CV y carta, y respuestas a formularios son apoyos automáticos calculados con la información que tú
            proporcionas. No constituyen asesoría laboral, legal ni profesional, ni garantizan entrevistas, ofertas ni contratación.
          </li>
          <li>
            Las vacantes provienen de plataformas de terceros. {APP_NAME} no es parte de la relación entre tú y la empresa o el cliente, no verifica sus ofertas y no
            responde por su existencia, veracidad, condiciones ni por fraudes de terceros. Verifica cada oferta antes de compartir datos o realizar pagos.
          </li>
          <li>
            Eres responsable de revisar el contenido (CV, carta, respuestas) antes de enviarlo y de que sea veraz. Con el envío automático activado, los formularios se
            envían bajo tu decisión y tu responsabilidad.
          </li>
        </ul>
      </Seccion>

      <Seccion titulo="Cuentas y acceso">
        <ul className="list-disc space-y-1 pl-5">
          <li>
            Se accede con una cuenta de Google. {APP_NAME} no recibe la contraseña de Google. Solo la cuenta del operador puede tener contraseña propia con
            verificación en dos pasos.
          </li>
          <li>Debes ser mayor de edad y tener capacidad legal para obligarte [REVISAR CON ABOGADO: edad mínima aplicable].</li>
          <li>
            Eres responsable de la actividad de tu cuenta, de tu navegador y de la extensión conectada. Cerrar sesión en todos lados desconecta la extensión. Avísanos si
            sospechas un uso no autorizado.
          </li>
          <li>Una persona, una cuenta. No compartas tu acceso ni lo ofrezcas a terceros.</li>
        </ul>
      </Seccion>

      <Seccion titulo="Uso aceptable">
        <p>Te comprometes a no:</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>Cargar contenido falso, suplantar a otra persona o postularte con datos ajenos sin su autorización.</li>
          <li>Cargar datos personales de terceros sin derecho a hacerlo, o contenido ilícito, difamatorio o que infrinja derechos de otros.</li>
          <li>
            Usar el servicio o la extensión para enviar spam, postulaciones masivas o engañosas, eludir captchas o controles de las plataformas, o incumplir los
            términos de las plataformas de empleo en las que te postulas. Cada plataforma tiene sus propias reglas; cumplirlas es tu responsabilidad.
          </li>
          <li>Intentar acceder a datos de otras cuentas, sondear o vulnerar la seguridad, hacer ingeniería inversa, o sobrecargar el servicio, incluido el intento reiterado de acceso.</li>
          <li>Extraer datos del servicio de forma automatizada, revenderlo o usarlo para fines distintos de tu búsqueda personal de empleo.</li>
          <li>Usar el servicio para fines ilegales.</li>
        </ul>
      </Seccion>

      <Seccion titulo="Propiedad intelectual">
        <p>
          El software, el diseño, los textos y las marcas de {APP_NAME}, y la extensión, son propiedad de su titular [COMPLETAR: titular, conforme al archivo LICENSE:
          Victor Salgado] y se reservan todos los derechos. Se te concede una licencia personal, limitada, revocable, no exclusiva e intransferible para usar el servicio y
          la extensión conforme a estos términos. No se te transfiere ningún derecho sobre el código fuente. Los componentes de terceros se rigen por sus propias licencias.
          Las marcas y contenidos de plataformas de vacantes y empresas pertenecen a sus titulares; {APP_NAME} no tiene afiliación con ellos [REVISAR CON ABOGADO].
        </p>
      </Seccion>

      <Seccion titulo="Tu contenido">
        <ul className="list-disc space-y-1 pl-5">
          <li>Conservas la titularidad de tu CV, respuestas y demás contenido que cargas.</li>
          <li>
            Nos otorgas el permiso limitado, no exclusivo y mientras tengas cuenta, de almacenar y procesar ese contenido únicamente para prestarte el servicio descrito
            arriba, incluido el envío de tu información a la empresa cuando tú lo apruebas o activas. No lo usamos para publicidad ni lo vendemos.
          </li>
          <li>Declaras que tienes derecho a cargarlo y que no infringe derechos de terceros.</li>
          <li>Puedes exportarlo o borrarlo desde la app. Lo que ya enviaste a una empresa o plataforma queda en poder de esta y fuera de nuestro control.</li>
        </ul>
      </Seccion>

      <Seccion titulo="Servicios de terceros">
        <p>
          El servicio depende de terceros (Google para el acceso; Neon y Vercel para base de datos y hospedaje; plataformas de vacantes; Chrome Web Store). Su
          disponibilidad y condiciones no dependen de {APP_NAME}, y su uso se rige además por sus propios términos.
        </p>
      </Seccion>

      <Seccion titulo="Sin garantías">
        <p>
          El servicio y la extensión se ofrecen «tal cual» y «según disponibilidad», sin garantías de ningún tipo, expresas o implícitas, en la medida permitida por la ley:
          no se garantiza que sean ininterrumpidos o libres de errores, que las vacantes estén vigentes o que los formularios se llenen o envíen correctamente en todos
          los sitios (los sitios de terceros pueden cambiar sin aviso) [REVISAR CON ABOGADO: alcance de la exclusión frente a derechos irrenunciables del consumidor].
        </p>
      </Seccion>

      <Seccion titulo="Limitación de responsabilidad">
        <p>
          En la medida máxima permitida por la ley, el prestador no responderá por daños indirectos, incidentales, especiales o consecuentes, pérdida de oportunidades
          laborales, de ingresos o de datos, ni por actos u omisiones de empresas, plataformas o terceros. La responsabilidad total del prestador frente a ti por cualquier
          reclamo relacionado con el servicio se limita a [COMPLETAR: monto o criterio de límite] [REVISAR CON ABOGADO: límite exacto y su validez conforme a la ley
          mexicana]. Nada de lo anterior excluye la responsabilidad que no pueda excluirse por ley, incluida la derivada de dolo o mala fe.
        </p>
        <p>
          Consumidores: si la ley federal de protección al consumidor te resulta aplicable, tus derechos irrenunciables no se ven afectados por estos términos.
          Puedes presentar quejas ante la Procuraduría Federal del Consumidor (PROFECO) [REVISAR CON ABOGADO: aplicabilidad de la normativa de consumo a un servicio
          gratuito y de acceso limitado, y leyendas obligatorias].
        </p>
      </Seccion>

      <Seccion titulo="Indemnización">
        <p>
          Aceptas responder por los reclamos de terceros que surjan de tu contenido o de tu uso del servicio en contravención de estos términos [REVISAR CON ABOGADO:
          conveniencia y alcance de esta cláusula].
        </p>
      </Seccion>

      <Seccion titulo="Terminación">
        <ul className="list-disc space-y-1 pl-5">
          <li>Puedes dejar de usar el servicio cuando quieras: usa «Borrar mis datos guardados», desinstala la extensión y solicita la baja de tu cuenta a [COMPLETAR: correo de contacto].</li>
          <li>
            Podemos suspender o cancelar tu cuenta, o cerrar el servicio, de forma inmediata si incumples estos términos, si hay riesgo para la seguridad o para otras
            personas, si lo exige la ley, o por razones operativas, incluido el cupo de cuentas [REVISAR CON ABOGADO: aviso previo exigible].
          </li>
          <li>Al terminar, tu licencia de uso cesa y tus datos se tratan conforme al aviso de privacidad. Subsistirán las cláusulas que por su naturaleza deban subsistir.</li>
        </ul>
      </Seccion>

      <Seccion titulo="Cambios a estos términos">
        <p>
          Podemos modificar estos términos. Los cambios se publican en esta página con una nueva fecha de actualización; si son sustanciales se procurará avisarte en la
          app. Usar el servicio después del cambio implica su aceptación [REVISAR CON ABOGADO: eficacia del consentimiento por uso continuado].
        </p>
      </Seccion>

      <Seccion titulo="Ley aplicable y jurisdicción">
        <p>
          Estos términos se rigen por las leyes de los Estados Unidos Mexicanos. Para su interpretación y cumplimiento, las partes se someten a los tribunales competentes
          de [COMPLETAR: ciudad y estado] [REVISAR CON ABOGADO: jurisdicción, y renuncia a otro fuero]. Antes de acudir a un juicio, las partes procurarán resolver la
          controversia de buena fe mediante el contacto indicado arriba.
        </p>
      </Seccion>

      <Seccion titulo="In English">
        <p>
          These terms govern use of {APP_NAME} (empleatech.site) and its Chrome extension, a personal job-search assistant that analyzes the CV you upload, searches
          third-party job listings, prepares application documents and, with the extension, fills and, if you enable it, submits application forms on your behalf. By
          signing in with Google or using the service you accept these terms. Outputs (scores, risk flags, drafts) are automated aids, not professional advice, and
          no job outcome is guaranteed. You are responsible for the truthfulness of your content, for reviewing it before it is sent, and for complying with the rules
          of each job platform. Accounts are limited in number and access may be changed or closed. The service is provided &quot;as is&quot; without warranties, and
          liability is limited to the extent permitted by law. You keep ownership of your content and grant a limited licence to process it only to provide the service.
          Either party may terminate at any time. The terms are governed by the laws of Mexico, with the courts of [COMPLETAR: ciudad y estado] having jurisdiction.
          The Spanish text prevails. [REVISAR CON ABOGADO]
        </p>
      </Seccion>

      <Seccion titulo="Contacto">
        <p>Dudas sobre estos términos: [COMPLETAR: correo de contacto].</p>
      </Seccion>
    </main>
  );
}
