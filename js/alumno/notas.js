/**
 * alumno/notas.js — Notas por curso (acción del servidor: aluNotas).
 */
import { api } from '../api.js';
import { exigirRol } from '../auth.js';
import { montarLayout } from '../layout.js';
import { esc } from '../ui.js';
import { fmtFecha } from '../utils.js';

const usuario = await exigirRol('ALUMNO');
const vista = montarLayout(usuario, 'notas', 'Mis notas', 'Calificaciones de cada curso');
vista.innerHTML = '<p class="cargando">Cargando…</p>';

const coma = (n) => String(n).replace('.', ',');

(async function () {
  let cursos;
  try { cursos = await api('aluNotas', {}); }
  catch (err) {
    vista.innerHTML = '<div class="aviso" role="alert">' + esc(err.message) + '</div><button class="boton boton--auto" id="btnReintentar" type="button">Reintentar</button>';
    document.getElementById('btnReintentar').addEventListener('click', () => location.reload());
    return;
  }
  if (!cursos.length) { vista.innerHTML = '<p class="vacio">Todavía no tienes cursos con notas.</p>'; return; }

  vista.innerHTML = cursos.map((c) => {
    const sin = c.promedio === null;
    const veredicto = sin ? '' : (c.aprobado ? '<span class="veredicto veredicto--ok">Aprobando</span>' : '<span class="veredicto veredicto--alerta">Por debajo del mínimo</span>');
    const filas = c.evaluaciones.length ? c.evaluaciones.map((e) =>
      '<tr><td><strong>' + esc(e.nombre) + '</strong><span class="celda-sec">' + esc(e.tipo) + (e.fecha ? ' · ' + esc(fmtFecha(e.fecha)) : '') + '</span></td>' +
      '<td>' + esc(coma(e.peso)) + '%</td>' +
      '<td class="celda-num">' + (e.nota === null ? '<span class="celda-sec">Pendiente</span>' : '<strong>' + esc(coma(e.nota)) + '</strong> <span class="celda-sec" style="display:inline">/ ' + esc(coma(e.nota_maxima)) + '</span>') + '</td>' +
      '<td>' + esc(e.comentario) + '</td></tr>').join('')
      : '<tr><td colspan="4" class="vacio">Este curso todavía no tiene evaluaciones.</td></tr>';
    return '<section class="curso-notas" aria-labelledby="c_' + esc(c.id_matricula) + '">' +
      '<div class="curso-notas__cab"><div><h2 id="c_' + esc(c.id_matricula) + '">' + esc(c.curso_nombre) + '</h2>' +
      '<p class="celda-sec">' + esc(c.grupo_codigo) + (c.estado_matricula === 'Finalizada' ? ' · Curso finalizado' : '') + '</p></div>' +
      '<div class="curso-notas__prom"><span class="curso-notas__valor">' + (sin ? '—' : esc(coma(c.promedio))) + '</span><span class="celda-sec">Promedio</span>' + veredicto + '</div></div>' +
      '<div class="tabla-contenedor"><table class="tabla"><caption class="solo-lector">Notas de ' + esc(c.curso_nombre) + '</caption><thead><tr><th scope="col">Evaluación</th><th scope="col">Peso</th><th scope="col" class="celda-num">Nota</th><th scope="col">Comentario</th></tr></thead><tbody>' + filas + '</tbody></table></div></section>';
  }).join('') + '<p class="campo__nota">El promedio se calcula con las evaluaciones que ya tienen nota, según el peso de cada una.</p>';
})();
