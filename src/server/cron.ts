import { createHash, timingSafeEqual } from "node:crypto";

/** Solo quien tenga CRON_SECRET (el programador de tareas de Vercel lo manda como «Bearer»). */
export function cronAutorizado(request: Request): boolean {
  const secreto = process.env.CRON_SECRET?.trim() ?? "";
  if (secreto.length < 16) return false;
  const h = (s: string) => createHash("sha256").update(s).digest();
  return timingSafeEqual(h(request.headers.get("authorization") ?? ""), h(`Bearer ${secreto}`));
}
