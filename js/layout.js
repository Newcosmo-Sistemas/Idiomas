/**
 * layout.js — Marco común de las pantallas internas (menú lateral por rol, usuario y cierre de sesión).
 *
 * Uso en cada página:
 *   const usuario = await exigirRol('ADMIN');
 *   const vista = montarLayout(usuario, 'panel', 'Panel');   // devuelve el <div> donde dibujar
 */
import { CONFIG } from './config.js';
import * as Auth from './auth.js';
import { esc } from './ui.js';

const MENU = {
  ADMIN: [
    { id: 'panel', texto: 'Panel', href: 'admin/dashboard.html' },
    { id: 'alumnos', texto: 'Alumnos', href: 'admin/alumnos.html' },
    { id: 'profesores', texto: 'Profesores', href: 'admin/profesores.html' },
    { id: 'cursos', texto: 'Cursos y grupos', href: 'admin/cursos.html' },
    { id: 'matriculas', texto: 'Matrículas', href: 'admin/matriculas.html' },
    { id: 'pagos', texto: 'Pagos', href: 'admin/pagos.html' }
  ],
  PROFESOR: [
    { id: 'grupos', texto: 'Mis grupos', href: 'profesor/mis-grupos.html' },
    { id: 'asistencia', texto: 'Asistencia', href: 'profesor/asistencia.html' },
    { id: 'notas', texto: 'Notas', href: 'profesor/notas.html' }
  ],
  ALUMNO: [
    { id: 'inicio', texto: 'Inicio', href: 'alumno/inicio.html' },
    { id: 'horario', texto: 'Horario', href: 'alumno/horario.html' },
    { id: 'notas', texto: 'Notas', href: 'alumno/notas.html' },
    { id: 'asistencia', texto: 'Asistencia', href: 'alumno/asistencia.html' },
    { id: 'pagos', texto: 'Pagos', href: 'alumno/pagos.html' }
  ]
};

export function montarLayout(usuario, activo, titulo, subtitulo) {
  document.title = titulo + ' · ' + CONFIG.ACADEMIA_NOMBRE;
  const items = (MENU[usuario.rol] || []).map((i) =>
    '<a class="menu__item" href="' + esc(CONFIG.ROOT + i.href) + '"' + (i.id === activo ? ' aria-current="page"' : '') + '>' + esc(i.texto) + '</a>'
  ).join('');

  document.body.innerHTML =
    '<div class="app">' +
      '<aside class="lateral">' +
        '<p class="lateral__marca">' + esc(CONFIG.ACADEMIA_NOMBRE) + '</p>' +
        '<nav class="menu" aria-label="Menú principal">' + items + '</nav>' +
        '<div class="lateral__usuario">' +
          '<p class="lateral__nombre">' + esc(usuario.nombre || usuario.email) + '</p>' +
          '<button class="lateral__salir" id="btnSalir" type="button">Cerrar sesión</button>' +
        '</div>' +
      '</aside>' +
      '<main class="contenido">' +
        '<header class="cabecera"><h1>' + esc(titulo) + '</h1>' +
          (subtitulo ? '<p class="cabecera__sub">' + esc(subtitulo) + '</p>' : '') + '</header>' +
        '<div id="vista"></div>' +
      '</main>' +
    '</div>';

  document.getElementById('btnSalir').addEventListener('click', () => Auth.logout());
  return document.getElementById('vista');
}
