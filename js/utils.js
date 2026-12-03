/**
 * utils.js — Formatos y validaciones pequeñas compartidas por todas las pantallas.
 */
import { CONFIG } from './config.js';

/** '2026-03-05' o '2026-03-05T10:30:00' → '05/03/2026' */
export function fmtFecha(v) {
  if (!v) return '';
  const m = String(v).match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? m[3] + '/' + m[2] + '/' + m[1] : String(v);
}

export function fmtMoneda(n) {
  const x = Number(n) || 0;
  return CONFIG.MONEDA + ' ' + x.toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function debounce(fn, ms = 300) {
  let t;
  return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
}

/** Misma regla que el servidor: mínimo 8 caracteres, con letras y números. */
export function claveValida(c) {
  return typeof c === 'string' && c.length >= 8 && /[A-Za-z]/.test(c) && /\d/.test(c);
}

/** Moneda sin decimales para gráficos: 'S/ 1,250' */
export function fmtMonedaCorta(n) {
  return CONFIG.MONEDA + ' ' + Math.round(Number(n) || 0).toLocaleString('es-PE');
}

const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
/** '2026-03' → 'mar' */
export function mesCorto(ym) {
  const m = String(ym).match(/^(\d{4})-(\d{2})$/);
  return m ? MESES_CORTOS[Number(m[2]) - 1] : String(ym);
}
