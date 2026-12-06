/**
 * profesor/asistencia.js — Toma de asistencia diaria (Presente, Tardanza, Ausente).
 * Acciones del servidor: profMisGrupos, profObtenerAsistencia, profGuardarAsistencia.
 */
import { api } from '../api.js';
import { exigirRol } from '../auth.js';
import { montarLayout } from '../layout.js';
import { esc, ocupado, toast, confirmar } from '../ui.js';
import { hoyISO, fmtFecha } from '../utils.js';
import { cargarGruposActivos, opcionesGrupos, parametro, diaDe } from './comun.js';

const ESTADOS = [['Presente', 'presente'], ['Tardanza', 'tardanza'], ['Ausente', 'ausente']];

const usuario = await exigirRol('PROFESOR');
const vista = montarLayout(usuario, 'asistencia', 'Asistencia', 'Registro diario de asistencia por grupo');

let grupos = [], grupo = null, alumnos = [], marcas = {}, sucio = false, grupoPrevio = '', fechaPrevia = '';
const $ = (id) => document.getElementById(id);

vista.innerHTML = '<p class="cargando">Cargando…</p>';

async function iniciar() {
  try { grupos = await cargarGruposActivos(); }
  catch (err) { vista.innerHTML = '<div class="aviso" role="alert">' + esc(err.message) + '</div>'; return; }
  if (!grupos.length) { vista.innerHTML = '<p class="vacio">No tienes grupos activos asignados.</p>'; return; }

  vista.innerHTML =
    '<div class="herramientas">' +
      '<div class="campo"><label for="selGrupo">Grupo</label><select class="entrada" id="selGrupo">' + opcionesGrupos(grupos) + '</select></div>' +
      '<div class="campo"><label for="fecha">Fecha</label><input class="entrada" id="fecha" type="date" max="' + hoyISO() + '" value="' + hoyISO() + '"></div>' +
    '</div>' +
    '<div class="aviso aviso--info" id="notaDia" hidden></div><div class="aviso" id="error" role="alert" hidden></div>' +
    '<div id="zona"><p class="cargando">Cargando…</p></div>';

  const pedido = parametro('grupo');
  if (pedido && grupos.some((g) => g.id_grupo === pedido)) $('selGrupo').value = pedido;
  grupoPrevio = $('selGrupo').value; fechaPrevia = $('fecha').value;

  $('zona').addEventListener('change', (e) => {
    if (e.target.matches('input[type=radio][data-m]')) { marcas[e.target.dataset.m].estado = e.target.value; sucio = true; pintarResumen(); }
  });
  $('zona').addEventListener('input', (e) => {
    if (e.target.matches('input[data-obs]')) { marcas[e.target.dataset.obs].observacion = e.target.value; sucio = true; pintarResumen(); }
  });
  $('selGrupo').addEventListener('change', () => cambiarContexto());
  $('fecha').addEventListener('change', () => cambiarContexto());
  await cargarAsistencia();
}

/** Si hay cambios sin guardar, pide confirmación antes de cambiar de grupo o de fecha. */
async function cambiarContexto() {
  if (sucio && !(await confirmar('Tienes cambios sin guardar. Si cambias de grupo o de fecha se perderán.', { titulo: 'Cambios sin guardar', textoOk: 'Descartar cambios', peligro: true }))) {
    $('selGrupo').value = grupoPrevio; $('fecha').value = fechaPrevia; return;
  }
  grupoPrevio = $('selGrupo').value; fechaPrevia = $('fecha').value;
  await cargarAsistencia();
}

async function cargarAsistencia() {
  $('error').hidden = true;
  grupo = grupos.find((g) => g.id_grupo === $('selGrupo').value);
  const fecha = $('fecha').value;
  if (grupo && grupo.fecha_inicio) $('fecha').min = String(grupo.fecha_inicio).slice(0, 10);

  const dia = diaDe(fecha);
  const programado = grupo && grupo.horarios.some((h) => h.dia_semana === dia);
  $('notaDia').hidden = !fecha || programado || !grupo.horarios.length;
  if (!$('notaDia').hidden) $('notaDia').textContent = 'El ' + dia.toLowerCase() + ' no figura en el horario de este grupo. Puedes registrar la asistencia igualmente (por ejemplo, una clase de recuperación).';

  if (!fecha) { $('zona').innerHTML = '<p class="vacio">Elige una fecha.</p>'; return; }
  $('zona').innerHTML = '<p class="cargando">Cargando…</p>';
  try {
    const r = await api('profObtenerAsistencia', { id_grupo: grupo.id_grupo, fecha: fecha });
    alumnos = r.alumnos; marcas = {};
    alumnos.forEach((a) => { marcas[a.id_matricula] = { estado: a.estado || '', observacion: a.observacion || '' }; });
    sucio = false;
    dibujar();
  } catch (err) {
    $('zona').innerHTML = '';
    $('error').textContent = err.message; $('error').hidden = false;
  }
}

function resumen() {
  const c = { Presente: 0, Tardanza: 0, Ausente: 0, '': 0 };
  alumnos.forEach((a) => { c[marcas[a.id_matricula].estado]++; });
  return c;
}
function pintarResumen() {
  const c = resumen();
  $('resumen').innerHTML = '<span><strong>' + c.Presente + '</strong> presentes</span><span><strong>' + c.Tardanza + '</strong> con tardanza</span><span><strong>' + c.Ausente + '</strong> ausentes</span>' +
    '<span class="' + (c[''] ? 'asis-pendiente' : '') + '"><strong>' + c[''] + '</strong> sin marcar</span>';
  $('btnGuardar').disabled = alumnos.length === 0 || c[''] === alumnos.length || !sucio;
}

function dibujar() {
  if (!alumnos.length) { $('zona').innerHTML = '<p class="vacio">Este grupo no tiene alumnos matriculados.</p>'; return; }
  const filas = alumnos.map((a) => {
    const nombre = a.apellidos + ', ' + a.nombres, m = marcas[a.id_matricula], id = esc(a.id_matricula);
    const seg = ESTADOS.map((e) => {
      const rid = 'r_' + id + '_' + e[1];
      return '<input class="seg__input" type="radio" id="' + rid + '" name="est_' + id + '" value="' + e[0] + '" data-m="' + id + '"' + (m.estado === e[0] ? ' checked' : '') + '>' +
             '<label class="seg__op seg__op--' + e[1] + '" for="' + rid + '">' + e[0] + '</label>';
    }).join('');
    return '<li class="asis-fila"><span class="asis-nombre">' + esc(nombre) + '</span>' +
      '<div class="seg" role="group" aria-label="Asistencia de ' + esc(nombre) + '">' + seg + '</div>' +
      '<input class="entrada entrada--obs" type="text" maxlength="200" placeholder="Observación (opcional)" data-obs="' + id + '" value="' + esc(m.observacion) + '" aria-label="Observación sobre ' + esc(nombre) + '"></li>';
  }).join('');

  $('zona').innerHTML =
    '<div class="asis-cab"><div class="asis-resumen" id="resumen" aria-live="polite"></div>' +
    '<button class="boton boton--sec boton--auto" id="btnTodos" type="button">Marcar todos presentes</button></div>' +
    '<ul class="asis-lista">' + filas + '</ul>' +
    '<div class="barra-guardar"><span class="campo__nota">' + esc(grupo.codigo) + ' · ' + esc(fmtFecha($('fecha').value)) + '</span>' +
    '<button class="boton boton--auto" id="btnGuardar" type="button" disabled>Guardar asistencia</button></div>';
  pintarResumen();

  $('btnTodos').addEventListener('click', () => {
    alumnos.forEach((a) => { marcas[a.id_matricula].estado = 'Presente'; });
    sucio = true; dibujar();
  });
  $('btnGuardar').addEventListener('click', guardar);
}

async function guardar() {
  $('error').hidden = true;
  const sin = resumen()[''];
  if (sin > 0 && !(await confirmar(sin + (sin === 1 ? ' alumno está sin marcar y no tendrá registro' : ' alumnos están sin marcar y no tendrán registro') + ' ese día. ¿Guardar de todos modos?', { titulo: 'Alumnos sin marcar', textoOk: 'Guardar de todos modos' }))) return;
  const registros = alumnos.filter((a) => marcas[a.id_matricula].estado)
    .map((a) => ({ id_matricula: a.id_matricula, estado: marcas[a.id_matricula].estado, observacion: marcas[a.id_matricula].observacion.trim() }));
  const btn = $('btnGuardar');
  ocupado(btn, true, 'Guardando…');
  try {
    const r = await api('profGuardarAsistencia', { id_grupo: grupo.id_grupo, fecha: $('fecha').value, registros: registros });
    toast('Asistencia guardada (' + r.guardados + ' alumnos)', 'ok');
    sucio = false;
    await cargarAsistencia();
  } catch (err) {
    $('error').textContent = err.message; $('error').hidden = false;
    ocupado(btn, false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
}

iniciar();
