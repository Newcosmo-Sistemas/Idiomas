/**
 * auth.js — Sesión en el navegador y control de acceso por rol.
 *
 * IMPORTANTE: estas comprobaciones solo mejoran la experiencia (ocultan pantallas).
 * La seguridad real está en Apps Script, que valida el token y el rol en cada petición.
 */
import { CONFIG } from './config.js';
import { api } from './api.js';

const KEY = CONFIG.SESION_KEY;

function leer() {
  try { return JSON.parse(sessionStorage.getItem(KEY)); } catch (e) { return null; }
}
function guardar(s) { sessionStorage.setItem(KEY, JSON.stringify(s)); }

export function haySesion() { const s = leer(); return !!(s && s.token && s.usuario); }
export function usuarioActual() { const s = leer(); return s ? s.usuario : null; }
export function limpiarSesion() { sessionStorage.removeItem(KEY); }

export async function login(email, password) {
  const d = await api('login', { email, password });
  guardar({ token: d.token, expira: d.expira, usuario: d.usuario });
  return d.usuario;
}

/** Confirma con el servidor que el token sigue vigente y refresca los datos del usuario. */
export async function validarSesion() {
  const usuario = await api('me', {}, { silencioso: true });
  const s = leer();
  if (s) { s.usuario = usuario; guardar(s); }
  return usuario;
}

export async function cambiarClave(actual, nueva) {
  await api('cambiarClave', { actual, nueva });
  const s = leer();
  if (s) { s.usuario.debe_cambiar_clave = false; guardar(s); }
}

export async function logout() {
  try { await api('logout', {}, { silencioso: true }); } catch (e) { /* si falla, igual se cierra localmente */ }
  limpiarSesion();
  location.replace(CONFIG.ROOT + CONFIG.RUTAS.LOGIN);
}

export function irAlInicio(usuario) {
  location.replace(CONFIG.ROOT + CONFIG.RUTAS[usuario.rol]);
}

/**
 * Guardia para las páginas internas. Úsala al inicio de cada una:
 *   const usuario = await exigirRol('ADMIN');
 * Si no hay sesión o el rol no corresponde, redirige al login.
 */
export async function exigirRol(...roles) {
  const volver = () => { location.replace(CONFIG.ROOT + CONFIG.RUTAS.LOGIN); return new Promise(() => {}); };
  const local = usuarioActual();
  if (!local || roles.indexOf(local.rol) === -1) { limpiarSesion(); return volver(); }
  try {
    const u = await validarSesion();
    if (roles.indexOf(u.rol) === -1 || u.debe_cambiar_clave) return volver();
    return u;
  } catch (e) {
    limpiarSesion();
    return volver();
  }
}
