/**
 * ui.js — Componentes de interfaz reutilizables (se ampliará con tablas y modales).
 */

/** Escapa texto antes de insertarlo como HTML. Úsalo SIEMPRE con datos que vienen de la hoja. */
export function esc(s) {
  return String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/** Bloquea un botón mientras se procesa y cambia su texto. */
export function ocupado(boton, activo, textoOcupado) {
  if (activo) {
    boton.dataset.texto = boton.textContent;
    boton.textContent = textoOcupado || 'Procesando…';
    boton.disabled = true;
    boton.setAttribute('aria-busy', 'true');
  } else {
    if (boton.dataset.texto) boton.textContent = boton.dataset.texto;
    boton.disabled = false;
    boton.removeAttribute('aria-busy');
  }
}

/** Mensaje breve en pantalla. tipo: 'ok' | 'error' | 'info' */
export function toast(mensaje, tipo = 'info') {
  let cont = document.getElementById('toasts');
  if (!cont) {
    cont = document.createElement('div');
    cont.id = 'toasts';
    cont.setAttribute('aria-live', 'polite');
    document.body.appendChild(cont);
  }
  const t = document.createElement('div');
  t.className = 'toast toast--' + tipo;
  t.textContent = mensaje;
  cont.appendChild(t);
  setTimeout(() => t.remove(), 4500);
}
