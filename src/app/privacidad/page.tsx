import type { Metadata } from "next";
import { APP_NAME, FECHA_LEGAL, RESPONSABLE } from "@/config/app";

export const metadata: Metadata = {
  title: "Privacidad",
  description: `Qué datos usa ${APP_NAME} y su extensión de Chrome, dónde se guardan y con quién se comparten (con nadie).`,
};

function Seccion({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section className="border-t-2 border-texto py-6">
      <h2 className="text-2xl font-black tracking-tight">{titulo}</h2>
      <div className="mt-3 space-y-3 text-tenue">{children}</div>
    </section>
  );
}

/** Política de privacidad pública (la pide la Chrome Web Store para publicar la extensión). Se lee sin iniciar sesión. */
export default function PrivacidadPage() {
  return (
    <main className="mx-auto max-w-3xl px-5 py-10">
      <p className="font-mono text-xs uppercase tracking-widest text-tenue">Actualizada el {FECHA_LEGAL}</p>
      <h1 className="mt-3 text-5xl font-black leading-[0.9] tracking-[-0.04em]">Privacidad</h1>
      <p className="mt-4 text-lg text-tenue">
        {APP_NAME} es un asistente personal de búsqueda de empleo. Tus datos son tuyos: se usan solo para buscarte vacantes, prepararte cada postulación y llenar
        formularios cuando tú lo pides. No se venden, no se comparten y no se usan para publicidad.
      </p>

      <Seccion titulo="Qué datos usa la app">
        <ul className="list-disc space-y-1 pl-5">
          <li>Tu CV y lo que la app entiende de él (experiencia, habilidades, estudios, datos de contacto).</li>
          <li>Tus respuestas para formularios (país, modalidad, salario esperado, idiomas, permiso de trabajo) y las que aprende cuando contestas preguntas nuevas.</li>
          <li>
            No te pide género, origen étnico, discapacidad, condición de veterano, religión ni salud. Si un formulario pregunta por tu género, origen étnico,
            discapacidad o condición de veterano, la extensión elige «Prefiero no decir» cuando existe esa opción; lo demás lo contestas tú. Las respuestas a esas
            preguntas se descartan y no se guardan. Te recomendamos no poner esos datos en tu CV.
          </li>
          <li>Las vacantes encontradas, tus postulaciones y su seguimiento.</li>
          <li>Tu acceso: la contraseña se guarda solo como huella (hash); el secreto de la verificación en dos pasos, cifrado.</li>
          <li>
            Si el acceso es con Google: el correo de la cuenta y el identificador que Google le asigna. No se reciben la contraseña ni se accede al correo, los
            contactos o los archivos de esa cuenta. También se guarda qué versión de este aviso y de los términos aceptaste, y cuándo.
          </li>
        </ul>
        <p>
          Se guardan en la base de datos de tu {APP_NAME} (PostgreSQL en Neon) y la app corre en Vercel. Las cookies son solo las de tu sesión; no hay cookies de
          terceros, analítica ni anuncios.
        </p>
      </Seccion>

      <Seccion titulo="Qué hace la extensión de Chrome">
        <ul className="list-disc space-y-1 pl-5">
          <li>
            En formularios de postulación de Greenhouse, Lever y Ashby lee las preguntas del formulario y las llena con tu perfil; adjunta tu CV y tu carta para esa
            vacante. En Workana, Upwork y Freelancer.com no funciona: la propuesta se arma en {APP_NAME} con la descripción que tú pegas, y tú la copias.
          </li>
          <li>Solo envía formularios completos de Greenhouse, Lever y Ashby: las primeras 5 veces con tu aprobación y después sola únicamente si lo activas, con un máximo de 10 al día. No marca casillas de términos ni resuelve captchas. Guarda en tu navegador qué respondió en cada envío.</li>
          <li>
            Para saber que enviaste el formulario, detecta el clic en su botón de envío y la página de confirmación. No registra otros clics, ni lo que escribes en
            otras páginas.
          </li>
          <li>
            Cuando envías, manda a tu {APP_NAME} la dirección y el título de esa página (para registrar la postulación) y tus respuestas a preguntas nuevas (para
            llenarlas la próxima vez).
          </li>
          <li>En las páginas de tu {APP_NAME} solo avisa que está instalada y recibe la conexión cuando pulsas «Conectar la extensión».</li>
          <li>
            Cuando pulsas «Guardar CV en Word», guarda ese archivo en tu carpeta Descargas, dentro de una carpeta del día (por ejemplo CV11-11), y borra los CV
            que ella misma guardó en carpetas de días anteriores a ayer. No lee ni toca ningún otro archivo de tu computadora.
          </li>
          <li>
            Guarda en tu navegador (almacenamiento local de la extensión) la dirección de tu {APP_NAME} y un token de conexión, si activaste el envío automático, cuántos envíos llevas hoy y un registro de los últimos 100 formularios que envió (dirección, fecha y respuestas) para no mandar dos veces la misma postulación. Desinstalarla lo borra.
          </li>
        </ul>
        <p>
          La extensión solo habla con tu {APP_NAME} (empleatech.site, o la dirección que tú configures), siempre cifrado (HTTPS) en internet. No manda datos a
          ningún otro servidor, no lee otras páginas y no registra tu historial de navegación.
        </p>
        <p>
          Para las preguntas abiertas de un formulario («¿por qué quieres trabajar aquí?») puede usar una IA que corre en tu propia computadora: Ollama
          (127.0.0.1) o la IA integrada de Chrome. A esa IA le pasa tu CV, la vacante y la pregunta; nada de eso sale de tu equipo. Si no tienes ninguna, esas
          preguntas las contestas tú.
        </p>
        <p>
          Con el envío automático encendido, la extensión abre sola tu lista del día una vez al día, a partir de las 9:00 (el permiso «alarms» solo sirve para
          eso). Cada noche {APP_NAME} te manda a tu propio correo un resumen: qué postulaciones salieron, a qué hora, cómo (solas, aprobadas por ti o a mano, con
          o sin respuestas de tu IA) y cuáles se trabaron. Para eso guarda en tu perfil la dirección, la empresa, el puesto y el motivo de cada envío o
          formulario trabado.
        </p>
      </Seccion>

      <Seccion titulo="Lo que declaramos en la Chrome Web Store">
        <p>Estas son las categorías de datos que maneja la extensión, con el alcance exacto de cada una:</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            <strong className="text-texto">Información de identificación personal:</strong> tu nombre, correo, teléfono, ciudad y enlaces profesionales, tomados
            de tu perfil para llenar formularios.
          </li>
          <li>
            <strong className="text-texto">Información de autenticación:</strong> el token de conexión con tu cuenta, guardado solo en tu navegador.
          </li>
          <li>
            <strong className="text-texto">Historial web:</strong> solo la dirección y el título de la página del formulario que envías, para registrar esa
            postulación.
          </li>
          <li>
            <strong className="text-texto">Actividad del usuario:</strong> solo el clic en el botón de envío de esos formularios.
          </li>
          <li>
            <strong className="text-texto">Contenido de sitios web:</strong> las preguntas del formulario y tus respuestas a preguntas nuevas, salvo las
            sensibles.
          </li>
        </ul>
        <p>
          El uso que {APP_NAME} hace de la información recibida de la extensión se ajusta a la Política de datos de usuario de Chrome Web Store, incluidos los
          requisitos de Uso limitado: solo se usa para el propósito de la extensión (llenar tus postulaciones y registrarlas), no se vende, no se transfiere a
          terceros, no se usa para publicidad ni para evaluar crédito, y nadie la lee salvo que tú lo pidas para darte soporte o que la ley lo exija.
        </p>
      </Seccion>

      <Seccion titulo="Con quién se comparten">
        <p>
          Con nadie. Quien entra con Google se autentica en Google, que confirma la identidad. Los únicos servicios que los alojan son la base de datos (Neon) y el hospedaje (Vercel), que los guardan y los sirven para {APP_NAME} y no
          los usan para nada más. El resumen de cada noche sale por el servidor de correo de {APP_NAME} solo hacia tu propio correo. Los datos de una postulación llegan a una empresa solo cuando se envía su formulario, por ti o por el envío que tú aprobaste o activaste.
        </p>
      </Seccion>

      <Seccion titulo="Tu control">
        <ul className="list-disc space-y-1 pl-5">
          <li>Puedes ver, corregir y borrar tu CV, tus respuestas y tus postulaciones desde la app.</li>
          <li>
            Si entras con Google, en Mi CV → Seguridad puedes borrar tu cuenta: se elimina todo, también tu correo y tu identificador de Google, y tu sesión y tu extensión dejan
            de servir. El proveedor de la base de datos puede conservar copias de recuperación por un plazo corto antes de eliminarlas.
          </li>
          <li>Cerrar sesión en todos lados o cambiar tu contraseña desconecta también la extensión.</li>
          <li>Desinstalar la extensión borra lo que guardaba en tu navegador.</li>
        </ul>
      </Seccion>

      <Seccion titulo="In English">
        <p>
          {APP_NAME} is a personal job-search assistant. Its Chrome extension fills job application forms (Greenhouse, Lever, Ashby)
          with your own {APP_NAME} profile, and only when you ask. It does not run on Workana, Upwork or Freelancer.com. Answers to sensitive questions (gender, ethnicity, disability, veteran status, religion, health) are discarded, not stored. On any other site it runs only on the tab where you click its
          icon (the &quot;activeTab&quot; and &quot;scripting&quot; permissions). It submits only complete Greenhouse, Lever and Ashby forms: the first 5 with your approval, then on its own only if you turn that on, at most 10 a day. It talks only to your{" "}
          {APP_NAME} server, keeps in the extension&apos;s local storage that server address, a connection token, the auto-send setting, the daily count and a log of the last 100 forms it sent (address, date and answers), and sends your data to no third party.
          When you click «Guardar CV en Word», it saves that CV to a dated folder inside your Downloads folder and deletes only CVs it saved there more than a
          day ago (the &quot;downloads&quot; permission); it never reads or touches any other file. For open-ended form questions it may use an AI that runs on
          your own computer (Ollama at 127.0.0.1, or Chrome&apos;s built-in AI): it passes your CV, the job and the question to it, and none of that leaves your device.
          With auto-send on, it opens your daily list once a day from 9:00 (the &quot;alarms&quot; permission is used only for that), and every night your {APP_NAME}
          emails you, and only you, a summary of what was sent, when, how, and which forms got stuck.
          No data is sold, shared, or used for advertising; there are no analytics or third-party cookies. Data categories handled: personally identifiable
          information (profile used to fill forms), authentication information (connection token), web history (only the URL and title of the application
          page you submit), user activity (only the click on that form&apos;s submit button) and website content (form questions, your answers to new
          questions, except sensitive ones). The use of information received from the extension adheres to the Chrome Web Store User Data Policy,
          including the Limited Use requirements.
        </p>
      </Seccion>

      <Seccion titulo="Responsable y tus derechos">
        <p>
          El responsable de tus datos personales es {RESPONSABLE.nombre}, con domicilio en {RESPONSABLE.lugar}. Contacto para todo lo relacionado con tus datos:{" "}
          <a href={`mailto:${RESPONSABLE.correo}`} className="font-semibold text-texto underline underline-offset-4">
            {RESPONSABLE.correo}
          </a>
          .
        </p>
        <p>
          Tus datos se usan para darte el servicio que pides (buscar vacantes, preparar y enviar tus postulaciones), que es su única finalidad. No hay finalidades
          secundarias como publicidad o perfiles comerciales.
        </p>
        <p>
          Puedes pedir en cualquier momento <strong>acceso</strong> a tus datos, su <strong>rectificación</strong>, su <strong>cancelación</strong> u{" "}
          <strong>oponerte</strong> a su uso (derechos ARCO), y <strong>revocar tu consentimiento</strong>. Casi todo lo puedes hacer tú desde la app; si no, escribe
          a ese correo desde la cuenta con la que entras, diciendo qué pides. Se te responde en un máximo de 20 días hábiles y, si procede, se cumple en los 15 días
          hábiles siguientes.
        </p>
        <p>Si este aviso cambia, la nueva versión se publica en esta misma página con su fecha arriba.</p>
        <p>
          Al crear tu cuenta aceptas este aviso y los{" "}
          <a href="/terminos" className="font-semibold text-texto underline underline-offset-4">
            términos de uso
          </a>
          .
        </p>
      </Seccion>
    </main>
  );
}
