/**
 * alumno/asistencia.js — Historial de asistencia (acción del servidor: aluAsistencia).
 */
import { api } from '../api.js';
import { exigirRol } from '../auth.js';
import { montarLayout } from '../layout.js';
import { esc } from '../ui.js';
import { fmtFecha, diaDe } from '../utils.js';

const PASO = 50;
const usuario = await exigirRol('ALUMNO');
const vista = montarLayout(usuario, 'asistencia', 'Mi asistencia', 'Historial de tus clases');
vista.innerHTML = '<p class="cargando">Cargando…</p>';

let registros = [];
const filtro = { grupo: '', estado: '' };
let visibles = PASO;
const $ = (id) => document.getElementById(id);
const CLASE = { Presente: 'estado--activo', Tardanza: 'estado--pendiente', Ausente: 'estado--vencido' };

(async function () {
  try { registros = (await api('aluAsistencia', {})).registros; }
  catch (err) {
    vista.innerHTML = '<div class="aviso" role="alert">' + esc(err.message) + '</div><button class="boton boton--auto" id="btnReintentar" type="button">Reintentar</button>';
    $('btnReintentar').addEventListener('click', () => location.reload());
    return;
  }
  if (!registros.length) { vista.innerHTML = '<p class="vacio">Todavía no hay asistencia registrada.</p>'; return; }

  const grupos = {};
  registros.forEach((r) => { grupos[r.id_grupo] = r.grupo_codigo; });
  const ids = Object.keys(grupos);
  vista.innerHTML =
    '<div id="resumen" class="cifras" aria-live="polite"></div>' +
    '<div class="herramientas">' +
      (ids.length > 1 ? '<div class="campo"><label for="fGrupo">Grupo</label><select class="entrada" id="fGrupo"><option value="">Todos</option>' + ids.map((i) => '<option value="' + esc(i) + '">' + esc(grupos[i]) + '</option>').join('') + '</select></div>' : '') +
      '<div class="campo"><label for="fEstado">Estado</label><select class="entrada" id="fEstado"><option value="">Todos</option><option>Presente</option><option>Tardanza</option><option>Ausente</option></select></div>' +
    '</div><p class="conteo" id="conteo" aria-live="polite"></p><div id="zona"></div>';
  if ($('fGrupo')) $('fGrupo').addEventListener('change', (e) => { filtro.grupo = e.target.value; visibles = PASO; dibujar(); });
  $('fEstado').addEventListener('change', (e) => { filtro.estado = e.target.value; visibles = PASO; dibujar(); });
  dibujar();
})();

function dibujar() {
  const delGrupo = registros.filter((r) => !filtro.grupo || r.id_grupo === filtro.grupo);
  const c = { Presente: 0, Tardanza: 0, Ausente: 0 };
  delGrupo.forEach((r) => { if (c[r.estado] !== undefined) c[r.estado]++; });
  const pct = delGrupo.length ? Math.round(((c.Presente + c.Tardanza) / delGrupo.length) * 1000) / 10 : null;
  $('resumen').innerHTML =
    '<div class="cifra"><span class="cifra__valor">' + (pct === null ? '—' : esc(String(pct).replace('.', ',')) + '%') + '</span><span class="cifra__texto">Asistencia (la tardanza cuenta)</span></div>' +
    '<div class="cifra"><span class="cifra__valor">' + c.Presente + '</span><span class="cifra__texto">Presentes</span></div>' +
    '<div class="cifra"><span class="cifra__valor">' + c.Tardanza + '</span><span class="cifra__texto">Tardanzas</span></div>' +
    '<div class="cifra"><span class="cifra__valor">' + c.Ausente + '</span><span class="cifra__texto">Ausencias</span></div>';

  const lista = delGrupo.filter((r) => !filtro.estado || r.estado === filtro.estado);
  $('conteo').textContent = lista.length + (lista.length === 1 ? ' registro' : ' registros');
  if (!lista.length) { $('zona').innerHTML = '<p class="vacio">No hay registros con ese filtro.</p>'; return; }
  const filas = lista.slice(0, visibles).map((r) =>
    '<tr><td>' + esc(fmtFecha(r.fecha)) + '<span class="celda-sec">' + esc(diaDe(r.fecha)) + '</span></td><td>' + esc(r.grupo_codigo) + '</td>' +
    '<td><span class="estado ' + (CLASE[r.estado] || 'estado--inactivo') + '">' + esc(r.estado) + '</span></td><td>' + esc(r.observacion) + '</td></tr>').join('');
  $('zona').innerHTML = '<div class="tabla-contenedor"><table class="tabla"><caption class="solo-lector">Historial de asistencia</caption><thead><tr><th scope="col">Fecha</th><th scope="col">Grupo</th><th scope="col">Estado</th><th scope="col">Observación</th></tr></thead><tbody>' + filas + '</tbody></table></div>' +
    (lista.length > visibles ? '<p class="seccion__pie"><button class="boton boton--sec boton--auto" id="btnMas" type="button">Mostrar más (' + (lista.length - visibles) + ' restantes)</button></p>' : '');
  if ($('btnMas')) $('btnMas').addEventListener('click', () => { visibles += PASO; dibujar(); });
}
