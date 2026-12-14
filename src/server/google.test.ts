import { describe, expect, it } from "vitest";
import { clienteGoogle, guardarIntento, leerIntento, nuevoIntento, urlDeAutorizacion, validarIdToken } from "./google";
import { cupoDeCuentas } from "./cupo";

const AHORA = 1_700_000_000_000;
const buenos = { iss: "https://accounts.google.com", aud: "cliente", nonce: "n", exp: AHORA / 1000 + 60, email_verified: true, email: "Uno@Example.com", sub: "1" };
const token = (datos: object) => `x.${Buffer.from(JSON.stringify(datos)).toString("base64url")}.y`;

describe("entrar con Google", () => {
  it("acepta solo un id_token para este cliente, vigente, con su nonce y correo verificado", () => {
    expect(validarIdToken(token(buenos), "cliente", "n", AHORA)).toEqual({ sub: "1", correo: "uno@example.com" });
    for (const malo of [{ iss: "https://otro.example" }, { aud: "otro" }, { nonce: "otro" }, { exp: AHORA / 1000 - 1 }, { email_verified: false }, { sub: "" }]) {
      expect(validarIdToken(token({ ...buenos, ...malo }), "cliente", "n", AHORA), JSON.stringify(malo)).toBeNull();
    }
    expect(validarIdToken("basura", "cliente", "n", AHORA)).toBeNull();
  });

  it("pide PKCE, state y nonce, y recupera el intento de la cookie", () => {
    const intento = nuevoIntento("/panel");
    const url = new URL(urlDeAutorizacion({ id: "cliente", secreto: "s" }, "https://x.test/api/acceso/google", intento));
    expect(url.searchParams.get("state")).toBe(intento.state);
    expect(url.searchParams.get("nonce")).toBe(intento.nonce);
    expect(url.searchParams.get("code_challenge_method")).toBe("S256");
    expect(url.toString()).not.toContain(intento.verifier);
    expect(leerIntento(guardarIntento(intento))).toEqual(intento);
    expect(leerIntento("e30")).toBeNull();
    expect(clienteGoogle({ GOOGLE_CLIENT_ID: "a" })).toBeNull();
  });

  it("el cupo es 3 si no se dice otra cosa, y un valor raro lo cierra", () => {
    expect(cupoDeCuentas({})).toBe(3);
    expect(cupoDeCuentas({ EMPLEATECH_CUPO: "12" })).toBe(12);
    expect(cupoDeCuentas({ EMPLEATECH_CUPO: "muchos" })).toBe(0);
  });
});
