/** Páginas de presentación: se leen sin sesión y no piden ni muestran tus datos. */
export const esPaginaDePresentacion = (ruta: string) => ruta === "/conoce" || ruta === "/privacidad" || ruta === "/terminos";
