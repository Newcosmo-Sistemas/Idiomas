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

const MESES_LARGOS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** Lista de meses para un <select>: [{ v: '2026-12', t: 'diciembre 2026' }, ...] */
export function opcionesMeses(atras = 12, adelante = 18) {
  const base = new Date(); base.setDate(1);
  const out = [];
  for (let i = -atras; i <= adelante; i++) {
    const d = new Date(base.getFullYear(), base.getMonth() + i, 1);
    out.push({ v: d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'), t: MESES_LARGOS[d.getMonth()] + ' ' + d.getFullYear() });
  }
  return out;
}

/** Hoy en formato AAAA-MM-DD (hora local). */
export function hoyISO() {
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

/** Días transcurridos desde una fecha AAAA-MM-DD hasta hoy (0 si es hoy o futura). */
export function diasDeAtraso(fecha) {
  const m = String(fecha || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return 0;
  const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
  const f = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Math.max(0, Math.round((hoy - f) / 86400000));
}

export const DIAS_SEMANA = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
export const ABREV = { Lunes: 'Lun', Martes: 'Mar', Miércoles: 'Mié', Jueves: 'Jue', Viernes: 'Vie', Sábado: 'Sáb', Domingo: 'Dom' };

/** Día de la semana ('Lunes'…) de una fecha AAAA-MM-DD. */
export function diaDe(fecha) {
  const m = String(fecha || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? DIAS_SEMANA[new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).getDay()] : '';
}
