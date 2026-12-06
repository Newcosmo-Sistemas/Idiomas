/**
 * alumno/horario.js — Horario semanal del alumno (acción del servidor: aluHorario).
 */
import { api } from '../api.js';
import { exigirRol } from '../auth.js';
import { montarLayout } from '../layout.js';
import { esc } from '../ui.js';
import { fmtFecha, DIAS_SEMANA } from '../utils.js';

const usuario = await exigirRol('ALUMNO');
const vista = montarLayout(usuario, 'horario', 'Mi horario', 'Tus clases de la semana');
vista.innerHTML = '<p class="cargando">Cargando…</p>';

(async function () {
  let grupos;
  try { grupos = await api('aluHorario', {}); }
  catch (err) {
    vista.innerHTML = '<div class="aviso" role="alert">' + esc(err.message) + '</div><button class="boton boton--auto" id="btnReintentar" type="button">Reintentar</button>';
    document.getElementById('btnReintentar').addEventListener('click', () => location.reload());
    return;
  }
  if (!grupos.length) { vista.innerHTML = '<p class="vacio">Todavía no estás matriculado en ningún grupo. Si ya te matriculaste, consulta en la academia.</p>'; return; }

  const porDia = {};
  grupos.forEach((g) => g.horarios.forEach((h) => { (porDia[h.dia_semana] = porDia[h.dia_semana] || []).push({ g: g, h: h }); }));
  const dias = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'].concat(porDia.Domingo ? ['Domingo'] : []);
  const hoy = DIAS_SEMANA[new Date().getDay()];

  const semana = dias.map((d) => {
    const clases = (porDia[d] || []).sort((a, b) => String(a.h.hora_inicio).localeCompare(String(b.h.hora_inicio)));
    return '<section class="dia' + (d === hoy ? ' dia--hoy' : '') + (clases.length ? '' : ' dia--vacio') + '" aria-labelledby="d_' + esc(d) + '">' +
      '<h2 id="d_' + esc(d) + '">' + esc(d) + (d === hoy ? ' <span class="dia__hoy">hoy</span>' : '') + '</h2>' +
      (clases.length ? clases.map((c) =>
        '<div class="clase"><strong>' + esc(c.h.hora_inicio) + ' a ' + esc(c.h.hora_fin) + '</strong><span>' + esc(c.g.curso_nombre) + '</span>' +
        '<span class="celda-sec">' + esc(c.g.codigo) + (c.h.aula ? ' · Aula ' + esc(c.h.aula) : '') + '</span>' +
        (c.g.profesor_nombre ? '<span class="celda-sec">Prof. ' + esc(c.g.profesor_nombre) + '</span>' : '') + '</div>').join('')
        : '<p class="dia__sin">Sin clases</p>') + '</section>';
  }).join('');

  const filas = grupos.map((g) =>
    '<tr><td><strong>' + esc(g.curso_nombre) + '</strong></td><td>' + esc(g.codigo) + '</td><td>' + esc(g.profesor_nombre) + '</td><td>' + esc(g.aula) + '</td>' +
    '<td>' + esc(fmtFecha(g.fecha_inicio)) + ' al ' + esc(fmtFecha(g.fecha_fin)) + '</td></tr>').join('');

  vista.innerHTML = '<div class="semana">' + semana + '</div>' +
    '<h2 class="subtitulo" style="margin-top:2.5rem">Mis grupos</h2>' +
    '<div class="tabla-contenedor"><table class="tabla"><caption class="solo-lector">Mis grupos</caption><thead><tr><th scope="col">Curso</th><th scope="col">Grupo</th><th scope="col">Profesor</th><th scope="col">Aula</th><th scope="col">Duración</th></tr></thead><tbody>' + filas + '</tbody></table></div>';
})();
