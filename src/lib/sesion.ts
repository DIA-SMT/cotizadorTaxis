/**
 * Sesión del panel: una cookie firmada (HMAC-SHA256) con vencimiento. Sin base de datos de usuarios:
 * hay una sola cuenta, definida por PANEL_USUARIO (mail) y PANEL_CLAVE. Es provisorio hasta conectar
 * el SSO de Ciudad Digital. Usa Web Crypto para poder correr tanto en el proxy como en las rutas.
 */
export const COOKIE_SESION = "taxi_panel";
export const DURACION_S = 12 * 60 * 60;

export function credenciales(): { usuario: string; clave: string } | null {
  const clave = process.env.PANEL_CLAVE;
  const usuario = process.env.PANEL_USUARIO;
  return clave && usuario ? { usuario: usuario.trim().toLowerCase(), clave } : null;
}

// Si no hay PANEL_SECRETO, la firma depende de la clave: cambiar la clave cierra todas las sesiones.
const secreto = () => process.env.PANEL_SECRETO ?? `taxi-smt:${process.env.PANEL_USUARIO}:${process.env.PANEL_CLAVE}`;

async function firmar(texto: string): Promise<string> {
  const cod = new TextEncoder();
  const llave = await crypto.subtle.importKey("raw", cod.encode(secreto()), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const firma = new Uint8Array(await crypto.subtle.sign("HMAC", llave, cod.encode(texto)));
  return btoa(String.fromCharCode(...firma)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** Comparación en tiempo constante. */
export function iguales(a: string, b: string): boolean {
  let d = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) d |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return d === 0;
}

const aHex = (t: string) => Array.from(new TextEncoder().encode(t), (b) => b.toString(16).padStart(2, "0")).join("");
const deHex = (h: string) => new TextDecoder().decode(new Uint8Array((h.match(/../g) ?? []).map((x) => parseInt(x, 16))));

export async function crearSesion(usuario: string): Promise<string> {
  const vence = Math.floor(Date.now() / 1000) + DURACION_S;
  // El mail va en hexadecimal: la cookie queda solo con caracteres que no necesitan escape.
  const cuerpo = `${aHex(usuario)}.${vence}`;
  return `${cuerpo}.${await firmar(cuerpo)}`;
}

/** Devuelve el usuario si la cookie es válida y no venció; si no, null. */
export async function leerSesion(valor: string | undefined): Promise<string | null> {
  if (!valor || !credenciales()) return null;
  const partes = valor.split(".");
  if (partes.length !== 3) return null;
  const [usuario, vence, firma] = partes;
  if (!(Number(vence) > Date.now() / 1000)) return null;
  if (!iguales(firma, await firmar(`${usuario}.${vence}`))) return null;
  return deHex(usuario);
}
