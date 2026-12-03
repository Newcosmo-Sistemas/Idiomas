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

/** Cuadro de diálogo accesible (usa <dialog>: Esc lo cierra y el foco queda dentro). */
export function abrirModal(titulo, cuerpo, opciones = {}) {
  const dlg = document.createElement('dialog');
  dlg.className = 'modal' + (opciones.ancho ? ' modal--ancho' : '');
  dlg.innerHTML =
    '<div class="modal__cab"><h2 class="modal__titulo"></h2>' +
    '<button class="modal__cerrar" type="button" aria-label="Cerrar">&times;</button></div>' +
    '<div class="modal__cuerpo"></div>';
  dlg.querySelector('.modal__titulo').textContent = titulo;
  const zona = dlg.querySelector('.modal__cuerpo');
  if (typeof cuerpo === 'string') zona.innerHTML = cuerpo; else zona.appendChild(cuerpo);
  dlg.querySelector('.modal__cerrar').addEventListener('click', () => dlg.close());
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
  dlg.addEventListener('close', () => dlg.remove());
  document.body.appendChild(dlg);
  dlg.showModal();
  dlg.cerrar = () => dlg.close();
  return dlg;
}

/** Pregunta de confirmación. Devuelve una promesa: true si el usuario acepta. */
export function confirmar(mensaje, { titulo = 'Confirmar', textoOk = 'Confirmar', peligro = false } = {}) {
  return new Promise((resolve) => {
    const caja = document.createElement('div');
    caja.innerHTML =
      '<p class="modal__texto"></p><div class="acciones-form">' +
      '<button class="boton boton--sec boton--auto" type="button" data-r="no">Cancelar</button>' +
      '<button class="boton boton--auto' + (peligro ? ' boton--peligro' : '') + '" type="button" data-r="si"></button></div>';
    caja.querySelector('.modal__texto').textContent = mensaje;
    caja.querySelector('[data-r="si"]').textContent = textoOk;
    const dlg = abrirModal(titulo, caja);
    let respuesta = false;
    caja.querySelector('[data-r="si"]').addEventListener('click', () => { respuesta = true; dlg.close(); });
    caja.querySelector('[data-r="no"]').addEventListener('click', () => dlg.close());
    dlg.addEventListener('close', () => resolve(respuesta));
    caja.querySelector('[data-r="no"]').focus();
  });
}

export async function copiarTexto(texto) {
  try { await navigator.clipboard.writeText(texto); return true; }
  catch (e) {
    const t = document.createElement('textarea');
    t.value = texto; document.body.appendChild(t); t.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (x) { ok = false; }
    t.remove();
    return ok;
  }
}

/** Muestra correo y contraseña temporal. La clave solo se ve en este momento. */
export function mostrarCredenciales({ titulo, email, clave }) {
  const caja = document.createElement('div');
  caja.innerHTML =
    '<p class="modal__texto">Entrega estos datos a la persona. <strong>La contraseña solo se muestra ahora</strong> y deberá cambiarla en su primer ingreso.</p>' +
    '<div class="credencial"><span>Correo</span><code data-c="email"></code></div>' +
    '<div class="credencial"><span>Contraseña temporal</span><code data-c="clave"></code></div>' +
    '<div class="acciones-form">' +
    '<button class="boton boton--sec boton--auto" type="button" data-a="copiar">Copiar datos</button>' +
    '<button class="boton boton--auto" type="button" data-a="listo">Listo</button></div>';
  caja.querySelector('[data-c="email"]').textContent = email;
  caja.querySelector('[data-c="clave"]').textContent = clave;
  const dlg = abrirModal(titulo, caja);
  caja.querySelector('[data-a="copiar"]').addEventListener('click', async (e) => {
    const ok = await copiarTexto('Correo: ' + email + '\nContraseña temporal: ' + clave);
    e.target.textContent = ok ? 'Copiado' : 'No se pudo copiar';
  });
  caja.querySelector('[data-a="listo"]').addEventListener('click', () => dlg.close());
  return dlg;
}
