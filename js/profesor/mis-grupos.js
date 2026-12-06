/**
 * profesor/mis-grupos.js — Grupos asignados al profesor y sus clases de hoy.
 */
import { api } from '../api.js';
import { exigirRol } from '../auth.js';
import { montarLayout } from '../layout.js';
import { esc, abrirModal } from '../ui.js';
import { DIAS_SEMANA, chipsHorario } from './comun.js';

const usuario = await exigirRol('PROFESOR');
const vista = montarLayout(usuario, 'grupos', 'Mis grupos', 'Grupos que tienes asignados');
let grupos = [];
const filtro = { estado: 'Activo' };

vista.innerHTML =
  '<section class="seccion" id="seccionHoy" aria-labelledby="tituloHoy"><h2 id="tituloHoy">Clases de hoy</h2><div id="zonaHoy"></div></section>' +
  '<div class="herramientas" style="margin-top:2rem"><div class="campo"><label for="fEstado">Mostrar</label><select class="entrada" id="fEstado"><option value="Activo">Activos</option><option value="">Todos</option></select></div></div>' +
  '<p class="conteo" id="conteo" aria-live="polite"></p><div id="zona"><p class="cargando">Cargando…</p></div>';
const $ = (id) => document.getElementById(id);

async function cargar() {
  try { grupos = await api('profMisGrupos', {}); dibujar(); }
  catch (err) {
    $('zona').innerHTML = '<div class="aviso" role="alert">' + esc(err.message) + '</div><button class="boton boton--auto" id="btnReintentar" type="button">Reintentar</button>';
    $('btnReintentar').addEventListener('click', cargar);
  }
}

function dibujarHoy() {
  const hoy = DIAS_SEMANA[new Date().getDay()];
  const clases = [];
  grupos.filter((g) => g.estado === 'Activo').forEach((g) => {
    g.horarios.filter((h) => h.dia_semana === hoy).forEach((h) => clases.push({ g: g, h: h }));
  });
  clases.sort((a, b) => String(a.h.hora_inicio).localeCompare(String(b.h.hora_inicio)));
  $('tituloHoy').textContent = 'Clases de hoy, ' + hoy.toLowerCase();
  $('zonaHoy').innerHTML = clases.length
    ? '<ul class="horario-lista">' + clases.map((c) =>
        '<li><span><strong>' + esc(c.h.hora_inicio) + ' a ' + esc(c.h.hora_fin) + '</strong> · ' + esc(c.g.codigo) + ' · ' + esc(c.g.curso_nombre) + (c.h.aula ? ' · Aula ' + esc(c.h.aula) : '') + '</span>' +
        '<a class="btn-link" href="asistencia.html?grupo=' + encodeURIComponent(c.g.id_grupo) + '">Tomar asistencia</a></li>').join('') + '</ul>'
    : '<p class="vacio">Hoy no tienes clases programadas.</p>';
}

function dibujar() {
  dibujarHoy();
  const lista = grupos.filter((g) => !filtro.estado || g.estado === filtro.estado)
    .sort((a, b) => String(a.codigo).localeCompare(String(b.codigo), 'es'));
  $('conteo').textContent = lista.length + ' ' + (lista.length === 1 ? 'grupo' : 'grupos');
  if (!lista.length) {
    $('zona').innerHTML = '<p class="vacio">' + (grupos.length ? 'No tienes grupos con ese estado.' : 'Todavía no tienes grupos asignados. La administración los asigna desde «Cursos y grupos».') + '</p>';
    return;
  }
  const filas = lista.map((g) => {
    const cls = g.estado === 'Activo' ? 'estado--activo' : (g.estado === 'Cancelado' ? 'estado--cancelado' : 'estado--inactivo');
    const id = encodeURIComponent(g.id_grupo);
    return '<tr><td><strong>' + esc(g.codigo) + '</strong><span class="celda-sec">Periodo ' + esc(g.periodo) + (g.aula ? ' · Aula ' + esc(g.aula) : '') + '</span></td>' +
      '<td>' + esc(g.curso_nombre) + '</td><td>' + chipsHorario(g) + '</td><td>' + esc(g.matriculados) + ' / ' + esc(g.cupo_max) + '</td>' +
      '<td><span class="estado ' + cls + '">' + esc(g.estado) + '</span></td>' +
      '<td class="tabla__acciones">' +
        '<button class="btn-link" type="button" data-id="' + esc(g.id_grupo) + '" aria-label="Ver alumnos de ' + esc(g.codigo) + '">Alumnos</button>' +
        '<a class="btn-link" href="asistencia.html?grupo=' + id + '" aria-label="Asistencia de ' + esc(g.codigo) + '">Asistencia</a>' +
        '<a class="btn-link" href="notas.html?grupo=' + id + '" aria-label="Notas de ' + esc(g.codigo) + '">Notas</a></td></tr>';
  }).join('');
  $('zona').innerHTML = '<div class="tabla-contenedor"><table class="tabla"><caption class="solo-lector">Mis grupos</caption><thead><tr>' +
    '<th scope="col">Grupo</th><th scope="col">Curso</th><th scope="col">Horario</th><th scope="col">Alumnos</th><th scope="col">Estado</th><th scope="col"><span class="solo-lector">Acciones</span></th>' +
    '</tr></thead><tbody>' + filas + '</tbody></table></div>';
}

$('zona').addEventListener('click', async (e) => {
  const b = e.target.closest('button[data-id]'); if (!b) return;
  const g = grupos.find((x) => x.id_grupo === b.dataset.id); if (!g) return;
  const caja = document.createElement('div');
  caja.innerHTML = '<p class="cargando">Cargando…</p>';
  const dlg = abrirModal('Alumnos de ' + g.codigo, caja);
  try {
    const lista = await api('profAlumnosGrupo', { id_grupo: g.id_grupo });
    caja.innerHTML = lista.length
      ? '<p class="modal__texto">' + lista.length + (lista.length === 1 ? ' alumno matriculado' : ' alumnos matriculados') + '</p><ol class="lista-simple">' + lista.map((a) => '<li>' + esc(a.apellidos + ', ' + a.nombres) + '</li>').join('') + '</ol>'
      : '<p class="vacio">Este grupo todavía no tiene alumnos matriculados.</p>';
  } catch (err) { caja.innerHTML = '<div class="aviso" role="alert">' + esc(err.message) + '</div>'; }
  dlg.querySelector('.modal__cerrar').focus();
});
$('fEstado').addEventListener('change', (e) => { filtro.estado = e.target.value; dibujar(); });
cargar();
