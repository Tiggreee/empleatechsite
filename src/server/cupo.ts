/** Cuántas cuentas de Google pueden existir (EMPLEATECH_CUPO). Cualquiera puede registrarse hasta llenarlo; 0 lo cierra. */
export function cupoDeCuentas(env: Record<string, string | undefined> = process.env): number {
  const texto = env.EMPLEATECH_CUPO?.trim();
  if (!texto) return 3;
  const n = Number(texto);
  return Number.isInteger(n) && n >= 0 ? n : 0;
}
