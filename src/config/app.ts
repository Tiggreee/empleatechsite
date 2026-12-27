export const APP_NAME = "EmpleaTech";
export const APP_SHORT_NAME = "EmpleaTech";
export const APP_SLUG = "empleatech";
export const APP_STORAGE_PREFIX = `${APP_SLUG}.v1`;
export const APP_PROFILE_ID = "local-profile";
export const APP_PROFILE_NAME = "Perfil principal";


/** Ficha de la extensión en la Chrome Web Store; con null, Autollenado explica cómo cargarla desde la carpeta. */
export const URL_EXTENSION_TIENDA: string | null = "https://chromewebstore.google.com/detail/lieobaefblcocglmfcgnjlljifnmaclb";

/**
 * Versión del aviso de privacidad y los términos. Al cambiarlos, cambia estas dos: cada cuenta de Google vuelve a aceptar
 * la próxima vez que entre, y queda guardado qué versión aceptó y cuándo.
 */
export const VERSION_LEGAL = "2026-12-26";
export const FECHA_LEGAL = "26 de diciembre de 2026";

/** Responsable de los datos personales (aviso de privacidad y términos). */
export const RESPONSABLE = { nombre: "Victor Manuel Salgado Luna", correo: "tiggreee@vmdev.lat", lugar: "Morelia, Michoacán, México" } as const;
