/**
 * admin/matriculas.js — Inscribir alumnos en grupos y generar sus mensualidades.
 * Acciones del servidor: listarMatriculas, matricular, estadoMatricula, generarPagos,
 * listarAlumnos, listarGrupos, listarCursos.
 */
import { api } from '../api.js';
import { exigirRol } from '../auth.js';
import { montarLayout } from '../layout.js';
import { esc, ocupado, toast, abrirModal, confirmar, campoHTML } from '../ui.js';
import { fmtMoneda, fmtFecha, debounce, opcionesMeses } from '../utils.js';

const usuario = await exigirRol('ADMIN');
const vista = montarLayout(usuario, 'matriculas', 'Matrículas', 'Inscripción de alumnos en grupos y sus mensualidades');

let matriculas = [], alumnos = [], grupos = [], cursos = [];
const filtro = { estado: 'Activa', grupo: '', q: '' };

vista.innerHTML =
  '<div class="herramientas">' +
    '<div class="campo campo--busqueda"><label for="fBuscar">Buscar</label><input class="entrada" id="fBuscar" type="search" placeholder="Alumno o grupo" autocomplete="off"></div>' +
    '<div class="campo"><label for="fEstado">Estado</label><select class="entrada" id="fEstado"><option value="Activa">Activas</option><option value="Retirada">Retiradas</option><option value="Finalizada">Finalizadas</option><option value="">Todas</option></select></div>' +
    '<div class="campo"><label for="fGrupo">Grupo</label><select class="entrada" id="fGrupo"><option value="">Todos los grupos</option></select></div>' +
    '<button class="boton boton--auto" id="btnNueva" type="button">Nueva matrícula</button>' +
  '</div>' +
  '<p class="conteo" id="conteo" aria-live="polite"></p><div id="zona"><p class="cargando">Cargando…</p></div>';

const $ = (id) => document.getElementById(id);

// ------------------------------------------------------------------ carga y lista
async function cargar() {
  try {
    const r = await Promise.all([api('listarMatriculas', {}), api('listarAlumnos', {}), api('listarGrupos', {}), api('listarCursos', {})]);
    matriculas = r[0]; alumnos = r[1]; grupos = r[2]; cursos = r[3];
    $('fGrupo').innerHTML = '<option value="">Todos los grupos</option>' +
      grupos.slice().sort((a, b) => String(a.codigo).localeCompare(String(b.codigo), 'es'))
        .map((g) => '<option value="' + esc(g.id_grupo) + '">' + esc(g.codigo) + ' · ' + esc(g.curso_nombre) + '</option>').join('');
    $('fGrupo').value = filtro.grupo;
    dibujar();
  } catch (err) {
    $('zona').innerHTML = '<div class="aviso" role="alert">' + esc(err.message) + '</div><button class="boton boton--auto" id="btnReintentar" type="button">Reintentar</button>';
    $('btnReintentar').addEventListener('click', cargar);
  }
}
async function recargarMatriculas() { matriculas = await api('listarMatriculas', {}); grupos = await api('listarGrupos', {}); dibujar(); }

function dibujar() {
  const q = filtro.q.trim().toLowerCase();
  const ape = {};
  alumnos.forEach((a) => { ape[a.id_alumno] = a.apellidos + ' ' + a.nombres; });
  const lista = matriculas
    .filter((m) => !filtro.estado || m.estado === filtro.estado)
    .filter((m) => !filtro.grupo || m.id_grupo === filtro.grupo)
    .filter((m) => !q || (m.alumno_nombre + ' ' + m.grupo_codigo + ' ' + m.curso_nombre).toLowerCase().indexOf(q) > -1)
    .sort((a, b) => String(ape[a.id_alumno] || a.alumno_nombre).localeCompare(String(ape[b.id_alumno] || b.alumno_nombre), 'es'));

  $('conteo').textContent = lista.length + ' ' + (lista.length === 1 ? 'matrícula' : 'matrículas');
  if (!lista.length) {
    $('zona').innerHTML = '<p class="vacio">' + (matriculas.length ? 'Ninguna matrícula coincide con los filtros.' : 'Aún no hay matrículas. Crea la primera con «Nueva matrícula».') + '</p>';
    return;
  }
  const filas = lista.map((m) => {
    const desc = Number(m.descuento) || 0;
    const neto = (Number(m.mensualidad_acordada) || 0) - desc;
    const cls = m.estado === 'Activa' ? 'estado--activo' : (m.estado === 'Retirada' ? 'estado--cancelado' : 'estado--inactivo');
    const id = esc(m.id_matricula), nom = esc(m.alumno_nombre) + ' en ' + esc(m.grupo_codigo);
    let acciones = '';
    if (m.estado === 'Activa') {
      acciones =
        '<button class="btn-link" type="button" data-a="pagos" data-id="' + id + '" aria-label="Generar mensualidades de ' + nom + '">Mensualidades</button>' +
        '<button class="btn-link" type="button" data-a="Finalizada" data-id="' + id + '" aria-label="Finalizar matrícula de ' + nom + '">Finalizar</button>' +
        '<button class="btn-link btn-link--peligro" type="button" data-a="Retirada" data-id="' + id + '" aria-label="Retirar a ' + nom + '">Retirar</button>';
    } else {
      acciones = '<button class="btn-link" type="button" data-a="Activa" data-id="' + id + '" aria-label="Reactivar matrícula de ' + nom + '">Reactivar</button>';
    }
    return '<tr><td><strong>' + esc(m.alumno_nombre) + '</strong></td>' +
      '<td>' + esc(m.grupo_codigo) + '<span class="celda-sec">' + esc(m.curso_nombre) + '</span></td>' +
      '<td>' + esc(fmtMoneda(neto)) + '<span class="celda-sec">' + (desc > 0 ? 'Con descuento de ' + esc(fmtMoneda(desc)) : 'Por mes') + '</span></td>' +
      '<td>' + esc(fmtFecha(m.fecha_matricula)) + '</td>' +
      '<td><span class="estado ' + cls + '">' + esc(m.estado) + '</span></td>' +
      '<td class="tabla__acciones">' + acciones + '</td></tr>';
  }).join('');
  $('zona').innerHTML = '<div class="tabla-contenedor"><table class="tabla"><caption class="solo-lector">Lista de matrículas</caption><thead><tr>' +
    '<th scope="col">Alumno</th><th scope="col">Grupo</th><th scope="col">Mensualidad</th><th scope="col">Matriculado el</th><th scope="col">Estado</th><th scope="col"><span class="solo-lector">Acciones</span></th>' +
    '</tr></thead><tbody>' + filas + '</tbody></table></div>';
}

// ------------------------------------------------------------------ utilidades del formulario
function hoyYm() { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); }

function ymDe(fecha) { return fecha ? String(fecha).slice(0, 7) : ''; }
function cursoDe(g) { return cursos.find((c) => c.id_curso === g.id_curso); }
function mesDefecto(g) {
  const ym = g ? ymDe(g.fecha_inicio) : '';
  return opcionesMeses().some((o) => o.v === ym) ? ym : hoyYm();
}

const CAMPOS_PAGOS = (g) => (
  campoHTML({ n: 'desde', et: 'Cobrar desde', req: true, opciones: opcionesMeses() }, mesDefecto(g)) +
  campoHTML({ n: 'meses', et: 'Número de mensualidades', req: true, tipo: 'number', min: 1, maxNum: 24, step: 1 }, (g && cursoDe(g) && cursoDe(g).duracion_meses) || 6) +
  campoHTML({ n: 'dia', et: 'Día de vencimiento (1 a 28)', req: true, tipo: 'number', min: 1, maxNum: 28, step: 1 }, 5)
);

function leerPagos(form) {
  const meses = Number(form.elements.meses.value), dia = Number(form.elements.dia.value);
  if (!form.elements.desde.value) throw new Error('Elige desde qué mes se cobra.');
  if (!Number.isInteger(meses) || meses < 1 || meses > 24) throw new Error('El número de mensualidades debe estar entre 1 y 24.');
  if (!Number.isInteger(dia) || dia < 1 || dia > 28) throw new Error('El día de vencimiento debe estar entre 1 y 28.');
  return { desde: form.elements.desde.value, meses: meses, dia_vencimiento: dia };
}

// ------------------------------------------------------------------ nueva matrícula
function formularioMatricula() {
  const alumnosOk = alumnos.filter((a) => a.estado === 'Activo')
    .sort((a, b) => (a.apellidos + a.nombres).localeCompare(b.apellidos + b.nombres, 'es'));
  const gruposOk = grupos.filter((g) => g.estado === 'Activo')
    .sort((a, b) => String(a.codigo).localeCompare(String(b.codigo), 'es'));
  if (!alumnosOk.length) { toast('Primero registra al menos un alumno activo.', 'error'); return; }
  if (!gruposOk.length) { toast('Primero crea un grupo activo en «Cursos y grupos».', 'error'); return; }

  const caja = document.createElement('div');
  caja.innerHTML =
    '<div class="aviso" role="alert" hidden></div>' +
    '<form novalidate>' +
      '<div class="campo"><label for="mBuscar">Buscar alumno</label><input class="entrada" id="mBuscar" type="search" placeholder="Escribe un nombre o documento" autocomplete="off"></div>' +
      '<div class="campo"><label for="f_id_alumno">Alumno <span aria-hidden="true">*</span></label><select class="entrada" id="f_id_alumno" name="id_alumno" size="1"></select></div>' +
      '<div class="campo"><label for="f_id_grupo">Grupo <span aria-hidden="true">*</span></label><select class="entrada" id="f_id_grupo" name="id_grupo">' +
        gruposOk.map((g) => {
          const lleno = Number(g.matriculados) >= Number(g.cupo_max);
          return '<option value="' + esc(g.id_grupo) + '"' + (lleno ? ' disabled' : '') + '>' + esc(g.codigo) + ' · ' + esc(g.curso_nombre) + ' · ' + esc(g.matriculados) + '/' + esc(g.cupo_max) + (lleno ? ' (completo)' : '') + '</option>';
        }).join('') + '</select></div>' +
      '<div class="form-rejilla">' +
        campoHTML({ n: 'mensualidad', et: 'Mensualidad (S/)', req: true, tipo: 'number', min: 0, step: '0.01' }, '') +
        campoHTML({ n: 'descuento', et: 'Descuento mensual (S/)', tipo: 'number', min: 0, step: '0.01' }, 0) +
      '</div>' +
      '<p class="campo__nota" id="resumenPrecio" aria-live="polite"></p>' +
      '<div class="campo campo--check"><label class="check"><input type="checkbox" id="chkPagos" checked> Generar las mensualidades ahora</label></div>' +
      '<div id="bloquePagos"><div class="form-rejilla">' + CAMPOS_PAGOS(null) + '</div></div>' +
      '<div class="acciones-form"><button class="boton boton--sec boton--auto" type="button" data-a="cancelar">Cancelar</button>' +
      '<button class="boton boton--auto" type="submit">Matricular</button></div>' +
    '</form>';
  const dlg = abrirModal('Nueva matrícula', caja, { ancho: true });
  const form = caja.querySelector('form'), aviso = caja.querySelector('.aviso');
  const selAlumno = form.elements.id_alumno, selGrupo = form.elements.id_grupo;

  function pintarAlumnos() {
    const q = form.querySelector('#mBuscar').value.trim().toLowerCase();
    const lista = alumnosOk.filter((a) => !q || (a.nombres + ' ' + a.apellidos + ' ' + a.dni).toLowerCase().indexOf(q) > -1);
    selAlumno.innerHTML = lista.length
      ? lista.map((a) => '<option value="' + esc(a.id_alumno) + '">' + esc(a.apellidos + ', ' + a.nombres) + ' · ' + esc(a.dni) + '</option>').join('')
      : '<option value="" disabled selected>Ningún alumno coincide</option>';
  }
  function resumen() {
    const m = Number(form.elements.mensualidad.value) || 0, d = Number(form.elements.descuento.value) || 0;
    caja.querySelector('#resumenPrecio').textContent = 'El alumno pagará ' + fmtMoneda(Math.max(0, m - d)) + ' por mes.';
  }
  function alCambiarGrupo() {
    const g = gruposOk.find((x) => x.id_grupo === selGrupo.value);
    const c = g ? cursoDe(g) : null;
    if (c) {
      form.elements.mensualidad.value = c.mensualidad_base;
      form.elements.meses.value = c.duracion_meses;
    }
    form.elements.desde.value = mesDefecto(g);
    resumen();
  }
  pintarAlumnos();
  const primero = gruposOk.find((g) => Number(g.matriculados) < Number(g.cupo_max));
  if (primero) selGrupo.value = primero.id_grupo;
  alCambiarGrupo();

  form.querySelector('#mBuscar').addEventListener('input', pintarAlumnos);
  selGrupo.addEventListener('change', alCambiarGrupo);
  form.elements.mensualidad.addEventListener('input', resumen);
  form.elements.descuento.addEventListener('input', resumen);
  form.querySelector('#chkPagos').addEventListener('change', (e) => { caja.querySelector('#bloquePagos').hidden = !e.target.checked; });
  caja.querySelector('[data-a="cancelar"]').addEventListener('click', () => dlg.close());
  form.querySelector('#mBuscar').focus();

  form.addEventListener('submit', async (e) => {
    e.preventDefault(); aviso.hidden = true;
    const mostrar = (t) => { aviso.textContent = t; aviso.hidden = false; };
    if (!selAlumno.value) return mostrar('Elige un alumno.');
    if (!selGrupo.value) return mostrar('Elige un grupo.');
    const mens = form.elements.mensualidad.value, desc = form.elements.descuento.value || '0';
    if (mens === '' || Number(mens) < 0) return mostrar('Indica la mensualidad.');
    if (Number(desc) < 0 || Number(desc) > Number(mens)) return mostrar('El descuento no puede ser mayor que la mensualidad.');
    let pagos = null;
    if (form.querySelector('#chkPagos').checked) { try { pagos = leerPagos(form); } catch (x) { return mostrar(x.message); } }

    const btn = form.querySelector('[type="submit"]');
    ocupado(btn, true, 'Matriculando…');
    let creada;
    try {
      creada = await api('matricular', { id_alumno: selAlumno.value, id_grupo: selGrupo.value, mensualidad_acordada: mens, descuento: desc });
    } catch (err) { mostrar(err.message); ocupado(btn, false); return; }

    let aviso2 = '';
    if (pagos) {
      try {
        const r = await api('generarPagos', { id_matricula: creada.id_matricula, desde: pagos.desde, meses: pagos.meses, dia_vencimiento: pagos.dia_vencimiento });
        aviso2 = ' Se generaron ' + r.generados + ' mensualidades.';
      } catch (err) {
        toast('Matrícula creada, pero no se pudieron generar las mensualidades: ' + err.message + ' Hazlo desde «Mensualidades».', 'error');
      }
    }
    dlg.close();
    await recargarMatriculas();
    if (!aviso2 && pagos) return;
    toast('Matrícula registrada.' + aviso2, 'ok');
  });
}

// ------------------------------------------------------------------ generar mensualidades de una matrícula existente
function formularioPagos(m) {
  const g = grupos.find((x) => x.id_grupo === m.id_grupo);
  const neto = (Number(m.mensualidad_acordada) || 0) - (Number(m.descuento) || 0);
  const caja = document.createElement('div');
  caja.innerHTML =
    '<p class="modal__texto"><strong>' + esc(m.alumno_nombre) + '</strong> · ' + esc(m.grupo_codigo) + '<br>Cada mensualidad será de ' + esc(fmtMoneda(neto)) + '. Los meses que ya existen no se duplican.</p>' +
    '<div class="aviso" role="alert" hidden></div><form novalidate><div class="form-rejilla">' + CAMPOS_PAGOS(g) + '</div>' +
    '<div class="acciones-form"><button class="boton boton--sec boton--auto" type="button" data-a="cancelar">Cancelar</button>' +
    '<button class="boton boton--auto" type="submit">Generar mensualidades</button></div></form>';
  const dlg = abrirModal('Generar mensualidades', caja, { ancho: true });
  const form = caja.querySelector('form'), aviso = caja.querySelector('.aviso');
  caja.querySelector('[data-a="cancelar"]').addEventListener('click', () => dlg.close());
  form.addEventListener('submit', async (e) => {
    e.preventDefault(); aviso.hidden = true;
    let p;
    try { p = leerPagos(form); } catch (x) { aviso.textContent = x.message; aviso.hidden = false; return; }
    const btn = form.querySelector('[type="submit"]');
    ocupado(btn, true, 'Generando…');
    try {
      const r = await api('generarPagos', { id_matricula: m.id_matricula, desde: p.desde, meses: p.meses, dia_vencimiento: p.dia_vencimiento });
      dlg.close();
      toast(r.generados + ' mensualidades generadas' + (r.omitidos ? ' (' + r.omitidos + ' ya existían)' : '') + '.', 'ok');
    } catch (err) { aviso.textContent = err.message; aviso.hidden = false; ocupado(btn, false); }
  });
}

// ------------------------------------------------------------------ cambios de estado
const TEXTOS = {
  Retirada: (m) => ({ titulo: 'Retirar alumno', ok: 'Retirar', peligro: true, msg: '¿Retirar a ' + m.alumno_nombre + ' del grupo ' + m.grupo_codigo + '? Libera su cupo. Sus mensualidades pendientes siguen registradas: revísalas en Pagos si no corresponde cobrarlas.' }),
  Finalizada: (m) => ({ titulo: 'Finalizar matrícula', ok: 'Finalizar', peligro: false, msg: '¿Marcar como finalizada la matrícula de ' + m.alumno_nombre + ' en ' + m.grupo_codigo + '? Se usa cuando terminó el curso. Sus notas y asistencia se conservan.' }),
  Activa: (m) => ({ titulo: 'Reactivar matrícula', ok: 'Reactivar', peligro: false, msg: '¿Reactivar la matrícula de ' + m.alumno_nombre + ' en ' + m.grupo_codigo + '? Ocupará un cupo del grupo.' })
};
async function cambiarEstado(m, estado) {
  const t = TEXTOS[estado](m);
  if (!(await confirmar(t.msg, { titulo: t.titulo, textoOk: t.ok, peligro: t.peligro }))) return;
  try {
    await api('estadoMatricula', { id_matricula: m.id_matricula, estado: estado });
    toast('Matrícula actualizada', 'ok');
    await recargarMatriculas();
  } catch (err) { toast(err.message, 'error'); }
}

// ------------------------------------------------------------------ eventos
$('zona').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-a]'); if (!b) return;
  const m = matriculas.find((x) => x.id_matricula === b.dataset.id); if (!m) return;
  if (b.dataset.a === 'pagos') formularioPagos(m); else cambiarEstado(m, b.dataset.a);
});
$('btnNueva').addEventListener('click', formularioMatricula);
$('fBuscar').addEventListener('input', debounce((e) => { filtro.q = e.target.value; dibujar(); }, 150));
$('fEstado').addEventListener('change', (e) => { filtro.estado = e.target.value; dibujar(); });
$('fGrupo').addEventListener('change', (e) => { filtro.grupo = e.target.value; dibujar(); });

cargar();
