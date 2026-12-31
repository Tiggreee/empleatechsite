/** Páginas de presentación: se leen sin sesión y no piden ni muestran tus datos. */
export const esPaginaDePresentacion = (ruta: string) => ruta === "/conoce" || ruta === "/privacidad" || ruta === "/terminos";

/** Con contraseña, lo que un buscador no debe visitar: piden sesión y solo lo mandarían a /entrar. */
export const RUTAS_SIN_BUSCADORES = [
  "/api/",
  "/analizar",
  "/autollenado",
  "/cv",
  "/entrar",
  "/freelance",
  "/hoy",
  "/inteligencia",
  "/panel",
  "/perfil",
  "/postulaciones",
  "/preparar",
  "/resultados",
  "/seguridad",
  "/vacantes",
];
