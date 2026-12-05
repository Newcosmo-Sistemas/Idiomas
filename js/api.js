/**
 * api.js — Único punto de comunicación con Google Apps Script.
 *
 * Uso:   const alumnos = await api('listarAlumnos', { estado: 'Activo' });
 * Si el servidor responde con error, lanza ApiError (con .code y .message).
 * Si la sesión expiró, limpia la sesión y vuelve al login automáticamente.
 */
import { CONFIG } from './config.js';

export class ApiError extends Error {
  constructor(message, code) {
    super(message);
    this.name = 'ApiError';
    this.code = code || 'ERROR';
  }
}

function leerToken() {
  try {
    const s = JSON.parse(sessionStorage.getItem(CONFIG.SESION_KEY));
    return s && s.token ? s.token : undefined;
  } catch (e) { return undefined; }
}

export async function api(action, payload = {}, opciones = {}) {
  if (!CONFIG.API_URL || CONFIG.API_URL.includes('PEGA_AQUI')) {
    throw new ApiError('Falta configurar la URL del servidor en js/config.js', 'CONFIG');
  }

  const ctrl = new AbortController();
  const temporizador = setTimeout(() => ctrl.abort(), CONFIG.TIMEOUT_MS);
  let res;
  try {
    res = await fetch(CONFIG.API_URL, {
      method: 'POST',
      // text/plain evita el preflight CORS, que Apps Script no soporta. NO cambiar a application/json.
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action, token: leerToken(), payload }),
      signal: ctrl.signal
    });
  } catch (e) {
    throw new ApiError(
      e.name === 'AbortError'
        ? 'El servidor tardó demasiado en responder. Intenta de nuevo.'
        : 'No se pudo conectar con el servidor. Revisa tu conexión a internet.',
      'RED'
    );
  } finally {
    clearTimeout(temporizador);
  }

  let json;
  try { json = await res.json(); }
  catch (e) {
    throw new ApiError('Respuesta inesperada del servidor. Verifica la implementación del Web App (acceso "Cualquier persona") y que la URL termine en /exec.', 'RESPUESTA');
  }

  if (!json.ok) {
    if (json.code === 'AUTH' && action !== 'login' && !opciones.silencioso) {
      sessionStorage.removeItem(CONFIG.SESION_KEY);
      location.replace(CONFIG.ROOT + CONFIG.RUTAS.LOGIN + '?expirada=1');
    }
    throw new ApiError(json.error || 'Error desconocido', json.code);
  }
  return json.data;
}
