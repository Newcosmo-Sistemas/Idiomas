/**
 * admin/cursos.js — Cursos (catálogo) y Grupos (secciones con profesor y horarios)
 * Acciones del servidor: listarCursos, crearCurso, editarCurso, listarGrupos, crearGrupo,
 * editarGrupo, listarProfesores, crearHorario, eliminarHorario.
 */
import { api } from '../api.js';
import { exigirRol } from '../auth.js';
import { montarLayout } from '../layout.js';
import { esc, ocupado, toast, abrirModal } from '../ui.js';
import { fmtMoneda, debounce } from '../utils.js';

const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
const ABREV = { Lunes: 'Lun', Martes: 'Mar', Miércoles: 'Mié', Jueves: 'Jue', Viernes: 'Vie', Sábado: 'Sáb', Domingo: 'Dom' };

const usuario = await exigirRol('ADMIN');
const vista = montarLayout(usuario, 'cursos', 'Cursos y grupos', 'Catálogo de cursos y grupos con sus horarios');

let cursos = [], grupos = [], profesores = [];
const fCursos = { estado: 'Activo' };
const fGrupos = { estado: 'Activo', q: '' };
let pestana = 'grupos';

vista.innerHTML =
  '<div class="tabs" role="tablist" aria-label="Secciones">' +
    '<button class="tabs__tab" role="tab" id="tabGrupos" aria-controls="panelGrupos" aria-selected="true" type="button">Grupos</button>' +
    '<button class="tabs__tab" role="tab" id="tabCursos" aria-controls="panelCursos" aria-selected="false" tabindex="-1" type="button">Cursos</button>' +
  '</div>' +
  '<section id="panelGrupos" role="tabpanel" aria-labelledby="tabGrupos">' +
    '<div class="herramientas">' +
      '<div class="campo campo--busqueda"><label for="gBuscar">Buscar</label><input class="entrada" id="gBuscar" type="search" placeholder="Código, curso o profesor" autocomplete="off"></div>' +
      '<div class="campo"><label for="gEstado">Mostrar</label><select class="entrada" id="gEstado"><option value="Activo">Activos</option><option value="Finalizado">Finalizados</option><option value="Cancelado">Cancelados</option><option value="">Todos</option></select></div>' +
      '<button class="boton boton--auto" id="btnNuevoGrupo" type="button">Nuevo grupo</button>' +
    '</div>' +
    '<p class="conteo" id="gConteo" aria-live="polite"></p><div id="gZona"><p class="cargando">Cargando…</p></div>' +
  '</section>' +
  '<section id="panelCursos" role="tabpanel" aria-labelledby="tabCursos" hidden>' +
    '<div class="herramientas">' +
      '<div class="campo"><label for="cEstado">Mostrar</label><select class="entrada" id="cEstado"><option value="Activo">Activos</option><option value="Inactivo">Inactivos</option><option value="">Todos</option></select></div>' +
      '<button class="boton boton--auto" id="btnNuevoCurso" type="button">Nuevo curso</button>' +
    '</div>' +
    '<p class="conteo" id="cConteo" aria-live="polite"></p><div id="cZona"><p class="cargando">Cargando…</p></div>' +
  '</section>';

const $ = (id) => document.getElementById(id);

// ------------------------------------------------------------------ carga
async function cargarTodo() {
  try {
    const r = await Promise.all([api('listarCursos', {}), api('listarGrupos', {}), api('listarProfesores', {})]);
    cursos = r[0]; grupos = r[1]; profesores = r[2];
    dibujarCursos(); dibujarGrupos();
    if (!cursos.length) cambiarPestana('cursos');
  } catch (err) {
    ['gZona', 'cZona'].forEach((z) => {
      $(z).innerHTML = '<div class="aviso" role="alert">' + esc(err.message) + '</div><button class="boton boton--auto" data-r="1" type="button">Reintentar</button>';
      $(z).querySelector('[data-r]').addEventListener('click', cargarTodo);
    });
  }
}
async function recargarGrupos() { grupos = await api('listarGrupos', {}); dibujarGrupos(); }

// ------------------------------------------------------------------ pestañas
function cambiarPestana(cual) {
  pestana = cual;
  [['grupos', 'tabGrupos', 'panelGrupos'], ['cursos', 'tabCursos', 'panelCursos']].forEach((t) => {
    const activa = t[0] === cual;
    $(t[1]).setAttribute('aria-selected', String(activa));
    $(t[1]).tabIndex = activa ? 0 : -1;
    $(t[2]).hidden = !activa;
  });
}
$('tabGrupos').addEventListener('click', () => cambiarPestana('grupos'));
$('tabCursos').addEventListener('click', () => cambiarPestana('cursos'));
document.querySelector('.tabs').addEventListener('keydown', (e) => {
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
  const nueva = pestana === 'grupos' ? 'cursos' : 'grupos';
  cambiarPestana(nueva);
  $(nueva === 'grupos' ? 'tabGrupos' : 'tabCursos').focus();
});

// ------------------------------------------------------------------ formulario genérico
function campoHTML(c, valor) {
  const id = 'f_' + c.n;
  const v = valor === undefined || valor === null ? '' : valor;
  let ctl;
  if (c.opciones) {
    ctl = '<select class="entrada" id="' + id + '" name="' + c.n + '"' + (c.req ? ' required aria-required="true"' : '') + '>' +
      c.opciones.map((o) => '<option value="' + esc(o.v) + '"' + (String(o.v) === String(v) ? ' selected' : '') + '>' + esc(o.t) + '</option>').join('') + '</select>';
  } else {
    ctl = '<input class="entrada" id="' + id + '" name="' + c.n + '" type="' + (c.tipo || 'text') + '" value="' + esc(v) + '" autocomplete="off"' +
      (c.req ? ' required aria-required="true"' : '') + (c.max ? ' maxlength="' + c.max + '"' : '') +
      (c.min !== undefined ? ' min="' + c.min + '"' : '') + (c.maxNum !== undefined ? ' max="' + c.maxNum + '"' : '') +
      (c.step ? ' step="' + c.step + '"' : '') + (c.ph ? ' placeholder="' + esc(c.ph) + '"' : '') + '>';
  }
  return '<div class="campo' + (c.ancho ? ' campo--ancho' : '') + '"><label for="' + id + '">' + esc(c.et) + (c.req ? ' <span aria-hidden="true">*</span>' : '') + '</label>' + ctl + '</div>';
}

function abrirFormulario({ titulo, campos, valores = {}, textoOk, nota, enviar }) {
  const caja = document.createElement('div');
  caja.innerHTML =
    '<div class="aviso" role="alert" hidden></div><form novalidate><div class="form-rejilla">' +
    campos.map((c) => campoHTML(c, valores[c.n])).join('') + '</div>' + (nota ? '<p class="campo__nota">' + esc(nota) + '</p>' : '') +
    '<div class="acciones-form"><button class="boton boton--sec boton--auto" type="button" data-a="cancelar">Cancelar</button>' +
    '<button class="boton boton--auto" type="submit">' + esc(textoOk) + '</button></div></form>';
  const dlg = abrirModal(titulo, caja, { ancho: true });
  const form = caja.querySelector('form'), aviso = caja.querySelector('.aviso');
  caja.querySelector('[data-a="cancelar"]').addEventListener('click', () => dlg.close());
  form.querySelector('input,select').focus();
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    aviso.hidden = true;
    const vals = {};
    campos.forEach((c) => { vals[c.n] = form.elements[c.n].value.trim(); });
    const falta = campos.find((c) => c.req && vals[c.n] === '');
    if (falta) { aviso.textContent = 'Completa el campo: ' + falta.et; aviso.hidden = false; form.elements[falta.n].focus(); return; }
    const btn = form.querySelector('[type="submit"]');
    ocupado(btn, true, 'Guardando…');
    try { await enviar(vals); dlg.close(); }
    catch (err) { aviso.textContent = err.message; aviso.hidden = false; }
    finally { ocupado(btn, false); }
  });
  return dlg;
}

/** Devuelve solo los campos que cambiaron respecto al registro original. */
function cambios(vals, reg, numericos = []) {
  const d = {};
  Object.keys(vals).forEach((k) => {
    const antes = reg[k] === undefined || reg[k] === null ? '' : String(reg[k]).slice(0, k.indexOf('fecha') === 0 ? 10 : 999);
    const igual = numericos.indexOf(k) > -1 ? Number(vals[k]) === Number(antes) : vals[k] === antes;
    if (!igual) d[k] = vals[k];
  });
  return d;
}

// ================================================================== CURSOS
function dibujarCursos() {
  const lista = cursos.filter((c) => !fCursos.estado || c.estado === fCursos.estado)
    .sort((a, b) => (a.idioma + a.nivel).localeCompare(b.idioma + b.nivel, 'es'));
  $('cConteo').textContent = lista.length + ' ' + (lista.length === 1 ? 'curso' : 'cursos');
  if (!lista.length) {
    $('cZona').innerHTML = '<p class="vacio">' + (cursos.length ? 'No hay cursos con ese estado.' : 'Aún no hay cursos. Crea el primero con «Nuevo curso», por ejemplo Inglés A1.') + '</p>';
    return;
  }
  const filas = lista.map((c) => {
    const activo = c.estado === 'Activo';
    return '<tr><td><strong>' + esc(c.nombre) + '</strong>' + (c.descripcion ? '<span class="celda-sec">' + esc(c.descripcion) + '</span>' : '') + '</td>' +
      '<td>' + esc(c.idioma) + '</td><td>' + esc(c.nivel) + '</td><td>' + esc(c.duracion_meses) + ' meses</td>' +
      '<td>' + esc(fmtMoneda(c.mensualidad_base)) + '</td>' +
      '<td><span class="estado ' + (activo ? 'estado--activo' : 'estado--inactivo') + '">' + esc(c.estado) + '</span></td>' +
      '<td class="tabla__acciones">' +
        '<button class="btn-link" type="button" data-a="editar" data-id="' + esc(c.id_curso) + '" aria-label="Editar ' + esc(c.nombre) + '">Editar</button>' +
        '<button class="btn-link' + (activo ? ' btn-link--peligro' : '') + '" type="button" data-a="estado" data-id="' + esc(c.id_curso) + '" aria-label="' + (activo ? 'Inactivar ' : 'Reactivar ') + esc(c.nombre) + '">' + (activo ? 'Inactivar' : 'Reactivar') + '</button>' +
      '</td></tr>';
  }).join('');
  $('cZona').innerHTML = '<div class="tabla-contenedor"><table class="tabla"><caption class="solo-lector">Lista de cursos</caption><thead><tr>' +
    '<th scope="col">Curso</th><th scope="col">Idioma</th><th scope="col">Nivel</th><th scope="col">Duración</th><th scope="col">Mensualidad</th><th scope="col">Estado</th><th scope="col"><span class="solo-lector">Acciones</span></th>' +
    '</tr></thead><tbody>' + filas + '</tbody></table></div>';
}

const CAMPOS_CURSO = [
  { n: 'idioma', et: 'Idioma', req: true, max: 60, ph: 'Inglés' },
  { n: 'nivel', et: 'Nivel', req: true, max: 20, ph: 'A1' },
  { n: 'nombre', et: 'Nombre (opcional)', max: 100, ph: 'Si lo dejas vacío: idioma y nivel' },
  { n: 'duracion_meses', et: 'Duración (meses)', req: true, tipo: 'number', min: 1, maxNum: 60, step: 1 },
  { n: 'mensualidad_base', et: 'Mensualidad base (' + 'S/)', req: true, tipo: 'number', min: 0, step: '0.01' },
  { n: 'descripcion', et: 'Descripción', ancho: true, max: 300 }
];

function formularioCurso(curso) {
  const editando = !!curso;
  abrirFormulario({
    titulo: editando ? 'Editar curso' : 'Nuevo curso', campos: CAMPOS_CURSO, textoOk: editando ? 'Guardar cambios' : 'Crear curso',
    valores: editando ? curso : { duracion_meses: 6 },
    nota: editando ? '' : 'La mensualidad base se usa como precio por defecto al matricular; en cada matrícula se puede ajustar.',
    enviar: async (v) => {
      if (editando) {
        if (!v.nombre) v.nombre = v.idioma + ' ' + v.nivel;
        const d = cambios(v, curso, ['duracion_meses', 'mensualidad_base']);
        if (!Object.keys(d).length) { toast('No hay cambios que guardar'); return; }
        await api('editarCurso', Object.assign({ id_curso: curso.id_curso }, d));
        toast('Cambios guardados', 'ok');
      } else {
        const p = {};
        Object.keys(v).forEach((k) => { if (v[k] !== '') p[k] = v[k]; });  // no enviar opcionales vacíos
        await api('crearCurso', p);
        toast('Curso creado', 'ok');
      }
      cursos = await api('listarCursos', {});
      dibujarCursos();
      await recargarGrupos();
    }
  });
}

$('cZona').addEventListener('click', async (e) => {
  const b = e.target.closest('button[data-a]'); if (!b) return;
  const c = cursos.find((x) => x.id_curso === b.dataset.id); if (!c) return;
  if (b.dataset.a === 'editar') { formularioCurso(c); return; }
  try {
    await api('editarCurso', { id_curso: c.id_curso, estado: c.estado === 'Activo' ? 'Inactivo' : 'Activo' });
    toast(c.estado === 'Activo' ? 'Curso inactivado' : 'Curso reactivado', 'ok');
    cursos = await api('listarCursos', {}); dibujarCursos();
  } catch (err) { toast(err.message, 'error'); }
});
$('btnNuevoCurso').addEventListener('click', () => formularioCurso(null));
$('cEstado').addEventListener('change', (e) => { fCursos.estado = e.target.value; dibujarCursos(); });

// ================================================================== GRUPOS
function resumenHorario(g) {
  if (!g.horarios || !g.horarios.length) return '<span class="celda-sec">Sin horario</span>';
  return g.horarios.map((h) => '<span class="chip-horario">' + esc(ABREV[h.dia_semana] || h.dia_semana) + ' ' + esc(h.hora_inicio) + '–' + esc(h.hora_fin) + '</span>').join(' ');
}

function dibujarGrupos() {
  const q = fGrupos.q.trim().toLowerCase();
  const lista = grupos
    .filter((g) => !fGrupos.estado || g.estado === fGrupos.estado)
    .filter((g) => !q || (g.codigo + ' ' + g.curso_nombre + ' ' + g.profesor_nombre).toLowerCase().indexOf(q) > -1)
    .sort((a, b) => String(a.codigo).localeCompare(String(b.codigo), 'es'));
  $('gConteo').textContent = lista.length + ' ' + (lista.length === 1 ? 'grupo' : 'grupos');
  if (!lista.length) {
    $('gZona').innerHTML = '<p class="vacio">' + (grupos.length ? 'Ningún grupo coincide con lo que buscas.' : 'Aún no hay grupos. Primero crea un curso y un profesor, y luego usa «Nuevo grupo».') + '</p>';
    return;
  }
  const filas = lista.map((g) => {
    const cls = g.estado === 'Activo' ? 'estado--activo' : (g.estado === 'Cancelado' ? 'estado--cancelado' : 'estado--inactivo');
    return '<tr><td><strong>' + esc(g.codigo) + '</strong><span class="celda-sec">Periodo ' + esc(g.periodo) + (g.aula ? ' · Aula ' + esc(g.aula) : '') + '</span></td>' +
      '<td>' + esc(g.curso_nombre) + '</td><td>' + esc(g.profesor_nombre) + '</td>' +
      '<td>' + resumenHorario(g) + '</td>' +
      '<td>' + esc(g.matriculados) + ' / ' + esc(g.cupo_max) + '</td>' +
      '<td><span class="estado ' + cls + '">' + esc(g.estado) + '</span></td>' +
      '<td class="tabla__acciones">' +
        '<button class="btn-link" type="button" data-a="horarios" data-id="' + esc(g.id_grupo) + '" aria-label="Horarios de ' + esc(g.codigo) + '">Horarios</button>' +
        '<button class="btn-link" type="button" data-a="editar" data-id="' + esc(g.id_grupo) + '" aria-label="Editar ' + esc(g.codigo) + '">Editar</button>' +
      '</td></tr>';
  }).join('');
  $('gZona').innerHTML = '<div class="tabla-contenedor"><table class="tabla"><caption class="solo-lector">Lista de grupos</caption><thead><tr>' +
    '<th scope="col">Grupo</th><th scope="col">Curso</th><th scope="col">Profesor</th><th scope="col">Horario</th><th scope="col">Alumnos</th><th scope="col">Estado</th><th scope="col"><span class="solo-lector">Acciones</span></th>' +
    '</tr></thead><tbody>' + filas + '</tbody></table></div>';
}

function formularioGrupo(grupo) {
  const editando = !!grupo;
  const cursosOk = cursos.filter((c) => c.estado === 'Activo' || (editando && c.id_curso === grupo.id_curso));
  const profsOk = profesores.filter((p) => p.estado === 'Activo' || (editando && p.id_profesor === grupo.id_profesor));
  if (!cursosOk.length) { toast('Primero crea al menos un curso activo.', 'error'); cambiarPestana('cursos'); return; }
  if (!profsOk.length) { toast('Primero crea al menos un profesor activo.', 'error'); return; }

  const campos = [
    { n: 'id_curso', et: 'Curso', req: true, opciones: cursosOk.map((c) => ({ v: c.id_curso, t: c.nombre })) },
    { n: 'id_profesor', et: 'Profesor', req: true, opciones: profsOk.map((p) => ({ v: p.id_profesor, t: p.apellidos + ', ' + p.nombres })) },
    { n: 'codigo', et: 'Código del grupo', req: true, max: 40, ph: 'ING-A1-MAÑANA' },
    { n: 'periodo', et: 'Periodo', req: true, max: 20, ph: '2026-1' },
    { n: 'aula', et: 'Aula', max: 40 },
    { n: 'cupo_max', et: 'Cupo máximo', req: true, tipo: 'number', min: 1, maxNum: 500, step: 1 },
    { n: 'fecha_inicio', et: 'Fecha de inicio', req: true, tipo: 'date' },
    { n: 'fecha_fin', et: 'Fecha de fin', req: true, tipo: 'date' }
  ];
  if (editando) campos.push({ n: 'estado', et: 'Estado', req: true, opciones: ['Activo', 'Finalizado', 'Cancelado'].map((s) => ({ v: s, t: s })) });

  abrirFormulario({
    titulo: editando ? 'Editar grupo' : 'Nuevo grupo', campos, textoOk: editando ? 'Guardar cambios' : 'Crear grupo',
    valores: editando ? grupo : { cupo_max: 15 },
    nota: editando ? '' : 'Después de crear el grupo, agrega sus horarios con el botón «Horarios».',
    enviar: async (v) => {
      if (editando) {
        const d = cambios(v, grupo, ['cupo_max']);
        if (!Object.keys(d).length) { toast('No hay cambios que guardar'); return; }
        await api('editarGrupo', Object.assign({ id_grupo: grupo.id_grupo }, d));
        toast('Cambios guardados', 'ok');
      } else {
        await api('crearGrupo', v);
        toast('Grupo creado', 'ok');
      }
      await recargarGrupos();
    }
  });
}

// ---------- Horarios de un grupo ----------
function abrirHorarios(idGrupo) {
  const actual = () => grupos.find((x) => x.id_grupo === idGrupo);
  const caja = document.createElement('div');
  const dlg = abrirModal('Horarios de ' + actual().codigo, caja, { ancho: true });

  function pintar() {
    const g = actual();
    const lista = g.horarios.length
      ? '<ul class="horario-lista">' + g.horarios.map((h) =>
          '<li><span><strong>' + esc(h.dia_semana) + '</strong> ' + esc(h.hora_inicio) + ' a ' + esc(h.hora_fin) + (h.aula ? ' · Aula ' + esc(h.aula) : '') + '</span>' +
          '<button class="btn-link btn-link--peligro" type="button" data-q="' + esc(h.id_horario) + '" aria-label="Quitar horario de ' + esc(h.dia_semana) + ' ' + esc(h.hora_inicio) + '">Quitar</button></li>').join('') + '</ul>'
      : '<p class="vacio">Este grupo todavía no tiene horarios.</p>';
    caja.innerHTML =
      '<p class="modal__texto">' + esc(g.curso_nombre) + ' · ' + esc(g.profesor_nombre) + '</p>' + lista +
      '<h3 class="subtitulo">Agregar horario</h3><div class="aviso" role="alert" hidden></div>' +
      '<form novalidate><div class="form-rejilla">' +
        campoHTML({ n: 'dia', et: 'Día', req: true, opciones: DIAS.map((d) => ({ v: d, t: d })) }, 'Lunes') +
        campoHTML({ n: 'aula', et: 'Aula (opcional)', max: 40, ph: g.aula ? 'Por defecto: ' + g.aula : '' }, '') +
        campoHTML({ n: 'ini', et: 'Hora de inicio', req: true, tipo: 'time' }, '') +
        campoHTML({ n: 'fin', et: 'Hora de fin', req: true, tipo: 'time' }, '') +
      '</div><div class="acciones-form"><button class="boton boton--sec boton--auto" type="button" data-a="cerrar">Cerrar</button>' +
      '<button class="boton boton--auto" type="submit">Agregar horario</button></div></form>';

    const aviso = caja.querySelector('.aviso'), form = caja.querySelector('form');
    caja.querySelector('[data-a="cerrar"]').addEventListener('click', () => dlg.close());
    caja.querySelectorAll('[data-q]').forEach((b) => b.addEventListener('click', async () => {
      try { await api('eliminarHorario', { id_horario: b.dataset.q }); await recargarGrupos(); pintar(); toast('Horario quitado', 'ok'); }
      catch (err) { aviso.textContent = err.message; aviso.hidden = false; }
    }));
    form.addEventListener('submit', async (e) => {
      e.preventDefault(); aviso.hidden = true;
      const dia = form.elements.dia.value, ini = form.elements.ini.value, fin = form.elements.fin.value, aula = form.elements.aula.value.trim();
      if (!ini || !fin) { aviso.textContent = 'Indica la hora de inicio y la de fin.'; aviso.hidden = false; return; }
      const p = { id_grupo: idGrupo, dia_semana: dia, hora_inicio: ini, hora_fin: fin };
      if (aula) p.aula = aula;
      const btn = form.querySelector('[type="submit"]');
      ocupado(btn, true, 'Agregando…');
      try { await api('crearHorario', p); await recargarGrupos(); pintar(); toast('Horario agregado', 'ok'); }
      catch (err) { aviso.textContent = err.message; aviso.hidden = false; ocupado(btn, false); }
    });
  }
  pintar();
}

$('gZona').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-a]'); if (!b) return;
  const g = grupos.find((x) => x.id_grupo === b.dataset.id); if (!g) return;
  if (b.dataset.a === 'editar') formularioGrupo(g); else abrirHorarios(g.id_grupo);
});
$('btnNuevoGrupo').addEventListener('click', () => formularioGrupo(null));
$('gBuscar').addEventListener('input', debounce((e) => { fGrupos.q = e.target.value; dibujarGrupos(); }, 150));
$('gEstado').addEventListener('change', (e) => { fGrupos.estado = e.target.value; dibujarGrupos(); });

cargarTodo();
