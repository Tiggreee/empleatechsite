import nodemailer from "nodemailer";

/**
 * Correo saliente por SMTP. Se configura en el servidor con SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS y
 * CORREO_REMITENTE (ver .env.example). Sin esas variables no se manda nada y se dice por qué.
 */
function transporte() {
  const host = process.env.SMTP_HOST?.trim();
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS;
  if (!host || !user || !pass) return null;
  const port = Number(process.env.SMTP_PORT ?? 465);
  return nodemailer.createTransport({ host, port, secure: port === 465, auth: { user, pass } });
}

export const correoConfigurado = () => transporte() !== null;

export async function enviarCorreo(para: string, asunto: string, texto: string, html: string): Promise<void> {
  const t = transporte();
  if (!t) throw new Error("Falta configurar SMTP_HOST, SMTP_USER y SMTP_PASS en el servidor.");
  const de = process.env.CORREO_REMITENTE?.trim() || (process.env.SMTP_USER as string).trim();
  await t.sendMail({ from: `EmpleaTech <${de}>`, to: para, subject: asunto, text: texto, html });
}
