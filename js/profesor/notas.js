/**
 * profesor/notas.js — Evaluaciones y calificaciones por grupo.
 * Acciones del servidor: profMisGrupos, profNotasGrupo, profCrearEvaluacion, profEditarEvaluacion,
 * profEliminarEvaluacion, profGuardarNotas.
 */
import { api } from '../api.js';
import { exigirRol } from '../auth.js';
import { montarLayout } from '../layout.js';
import { esc, ocupado, toast, confirmar, abrirModal, abrirFormulario } from '../ui.js';
import { fmtFecha } from '../utils.js';
import { cargarGruposActivos, opcionesGrupos, parametro } from './comun.js';

const TIPOS = ['Examen', 'Práctica', 'Oral', 'Tarea', 'Proyecto', 'Otro'];

const usuario = await exigirRol('PROFESOR');
const vista = montarLayout(usuario, 'notas', 'Notas', 'Evaluaciones y calificaciones por grupo');

let grupos = [], grupo = null, datos = null, grupoPrevio = '';
const cambios = new Map();           // "idEval|idMatricula" -> { e, m, nota, comentario }
const $ = (id) => document.getElementById(id);
const clave = (e, m) => e + '|' + m;

vista.innerHTML = '<p class="cargando">Cargando…</p>';

async function iniciar() {
  try { grupos = await cargarGruposActivos(); }
  catch (err) { vista.innerHTML = '<div class="aviso" role="alert">' + esc(err.message) + '</div>'; return; }
  if (!grupos.length) { vista.innerHTML = '<p class="vacio">No tienes grupos activos asignados.</p>'; return; }

  vista.innerHTML =
    '<div class="herramientas">' +
      '<div class="campo"><label for="selGrupo">Grupo</label><select class="entrada" id="selGrupo">' + opcionesGrupos(grupos) + '</select></div>' +
      '<button class="boton boton--auto" id="btnEval" type="button">Nueva evaluación</button>' +
    '</div>' +
    '<div class="aviso" id="error" role="alert" hidden></div><div id="zona"><p class="cargando">Cargando…</p></div>';
  const pedido = parametro('grupo');
  if (pedido && grupos.some((g) => g.id_grupo === pedido)) $('selGrupo').value = pedido;
  grupoPrevio = $('selGrupo').value;

  $('selGrupo').addEventListener('change', async () => {
    if (cambios.size && !(await confirmar('Tienes notas sin guardar. Si cambias de grupo se perderán.', { titulo: 'Cambios sin guardar', textoOk: 'Descartar cambios', peligro: true }))) {
      $('selGrupo').value = grupoPrevio; return;
    }
    grupoPrevio = $('selGrupo').value; cargar(false);
  });
  $('btnEval').addEventListener('click', () => formularioEvaluacion(null));
  $('zona').addEventListener('input', alEscribir);
  $('zona').addEventListener('click', alHacerClic);
  cargar(false);
}

async function cargar(conservar) {
  $('error').hidden = true;
  grupo = grupos.find((g) => g.id_grupo === $('selGrupo').value);
  if (!conservar) cambios.clear();
  try { datos = await api('profNotasGrupo', { id_grupo: grupo.id_grupo }); dibujar(); }
  catch (err) { $('zona').innerHTML = ''; $('error').textContent = err.message; $('error').hidden = false; }
}

// ------------------------------------------------------------------ datos de una celda
function original(e, m) {
  const a = datos.alumnos.find((x) => x.id_matricula === m);
  return a && a.notas[e] ? a.notas[e] : null;
}
function base(e, m) {
  const o = original(e, m);
  return { nota: o ? String(o.nota) : '', comentario: o && o.comentario ? String(o.comentario) : '' };
}
function actual(e, m) { return cambios.get(clave(e, m)) || base(e, m); }

function registrar(e, m, parche) {
  const b = base(e, m), cur = Object.assign({}, actual(e, m), parche);
  if (cur.nota === b.nota && cur.comentario === b.comentario) cambios.delete(clave(e, m));
  else cambios.set(clave(e, m), { e: e, m: m, nota: cur.nota, comentario: cur.comentario });
}

// ------------------------------------------------------------------ dibujo
function dibujar() {
  const evs = datos.evaluaciones, als = datos.alumnos;
  if (!evs.length) {
    $('zona').innerHTML = '<p class="vacio">Este grupo aún no tiene evaluaciones. Crea la primera con «Nueva evaluación» (por ejemplo, Examen parcial) para empezar a registrar notas.</p>';
    return;
  }
  if (!als.length) { $('zona').innerHTML = '<p class="vacio">Este grupo no tiene alumnos matriculados.</p>'; return; }

  const peso = evs.reduce((s, e) => s + Number(e.peso), 0);
  const pesoTxt = Math.round(peso * 100) / 100;
  const cab = evs.map((e) =>
    '<th scope="col" class="col-eval"><strong>' + esc(e.nombre) + '</strong>' +
    '<span class="celda-sec">' + esc(e.tipo) + ' · ' + esc(e.peso) + '% · sobre ' + esc(e.nota_maxima) + '</span>' +
    (e.fecha ? '<span class="celda-sec">' + esc(fmtFecha(e.fecha)) + '</span>' : '') +
    '<span class="col-eval__acciones"><button class="btn-link" type="button" data-ed="' + esc(e.id_evaluacion) + '" aria-label="Editar evaluación ' + esc(e.nombre) + '">Editar</button>' +
    '<button class="btn-link btn-link--peligro" type="button" data-del="' + esc(e.id_evaluacion) + '" aria-label="Quitar evaluación ' + esc(e.nombre) + '">Quitar</button></span></th>').join('');

  const filas = als.map((a) => {
    const nombre = a.apellidos + ', ' + a.nombres;
    const celdas = evs.map((e) => {
      const c = actual(e.id_evaluacion, a.id_matricula), cambiado = cambios.has(clave(e.id_evaluacion, a.id_matricula));
      return '<td><div class="nota-celda"><input class="entrada entrada--nota' + (cambiado ? ' entrada--cambio' : '') + '" type="number" inputmode="decimal" min="0" max="' + esc(e.nota_maxima) + '" step="0.01"' +
        ' data-e="' + esc(e.id_evaluacion) + '" data-m="' + esc(a.id_matricula) + '" value="' + esc(c.nota) + '" aria-label="Nota de ' + esc(nombre) + ' en ' + esc(e.nombre) + '">' +
        '<button class="nota-com' + (c.comentario ? ' nota-com--tiene' : '') + '" type="button" data-ce="' + esc(e.id_evaluacion) + '" data-cm="' + esc(a.id_matricula) + '" aria-label="' + (c.comentario ? 'Ver o editar comentario de ' : 'Agregar comentario a ') + esc(nombre) + ' en ' + esc(e.nombre) + '" title="Comentario">' + (c.comentario ? 'Com.' : '+') + '</button></div></td>';
    }).join('');
    return '<tr><th scope="row" class="col-fija">' + esc(nombre) + '</th>' + celdas +
      '<td class="celda-num"><strong>' + (a.promedio === null ? '—' : esc(String(a.promedio).replace('.', ','))) + '</strong></td></tr>';
  }).join('');

  $('zona').innerHTML =
    '<p class="campo__nota">Pesos asignados: <strong>' + esc(pesoTxt) + '%</strong> de 100%.' + (peso < 99.99 ? ' El promedio se calcula con las evaluaciones que ya tienen nota.' : '') + '</p>' +
    '<div class="tabla-contenedor"><table class="tabla notas"><caption class="solo-lector">Notas del grupo ' + esc(grupo.codigo) + '</caption><thead><tr><th scope="col" class="col-fija">Alumno</th>' + cab +
    '<th scope="col" class="celda-num">Promedio</th></tr></thead><tbody>' + filas + '</tbody></table></div>' +
    '<div class="barra-guardar"><span class="campo__nota" id="estadoCambios" aria-live="polite"></span>' +
    '<button class="boton boton--auto" id="btnGuardar" type="button">Guardar notas</button></div>';
  actualizarBoton();
}

function actualizarBoton() {
  const n = cambios.size, btn = $('btnGuardar');
  if (!btn) return;
  btn.disabled = n === 0;
  $('estadoCambios').textContent = n ? n + (n === 1 ? ' cambio sin guardar' : ' cambios sin guardar') : 'Sin cambios pendientes';
}

// ------------------------------------------------------------------ eventos de la tabla
function alEscribir(ev) {
  const t = ev.target;
  if (!t.matches('input[data-e]')) return;
  registrar(t.dataset.e, t.dataset.m, { nota: t.value.trim() });
  const e = datos.evaluaciones.find((x) => x.id_evaluacion === t.dataset.e);
  const n = Number(t.value);
  t.setAttribute('aria-invalid', String(t.value !== '' && (!isFinite(n) || n < 0 || n > Number(e.nota_maxima))));
  t.classList.toggle('entrada--cambio', cambios.has(clave(t.dataset.e, t.dataset.m)));
  actualizarBoton();
}

function alHacerClic(ev) {
  const b = ev.target.closest('button');
  if (!b) return;
  if (b.id === 'btnGuardar') guardar();
  else if (b.dataset.ed) formularioEvaluacion(datos.evaluaciones.find((x) => x.id_evaluacion === b.dataset.ed));
  else if (b.dataset.del) quitarEvaluacion(datos.evaluaciones.find((x) => x.id_evaluacion === b.dataset.del));
  else if (b.dataset.ce) editarComentario(b.dataset.ce, b.dataset.cm);
}

function editarComentario(e, m) {
  const a = datos.alumnos.find((x) => x.id_matricula === m), ev = datos.evaluaciones.find((x) => x.id_evaluacion === e);
  const cur = actual(e, m);
  const caja = document.createElement('div');
  if (cur.nota === '') {
    caja.innerHTML = '<p class="modal__texto">Primero escribe la nota de ' + esc(a.nombres + ' ' + a.apellidos) + ' en «' + esc(ev.nombre) + '». El comentario se guarda junto con la nota.</p>' +
      '<div class="acciones-form"><button class="boton boton--auto" type="button" data-a="ok">Entendido</button></div>';
    const dlg = abrirModal('Comentario', caja);
    caja.querySelector('[data-a="ok"]').addEventListener('click', () => dlg.close());
    return;
  }
  caja.innerHTML = '<p class="modal__texto">' + esc(a.nombres + ' ' + a.apellidos) + ' · ' + esc(ev.nombre) + ' · nota ' + esc(cur.nota) + '</p>' +
    '<div class="campo"><label for="txtCom">Comentario (opcional)</label><textarea class="entrada entrada--area" id="txtCom" maxlength="200" rows="4"></textarea></div>' +
    '<div class="acciones-form"><button class="boton boton--sec boton--auto" type="button" data-a="cancelar">Cancelar</button><button class="boton boton--auto" type="button" data-a="ok">Aceptar</button></div>';
  const dlg = abrirModal('Comentario', caja);
  const txt = caja.querySelector('#txtCom'); txt.value = cur.comentario; txt.focus();
  caja.querySelector('[data-a="cancelar"]').addEventListener('click', () => dlg.close());
  caja.querySelector('[data-a="ok"]').addEventListener('click', () => { registrar(e, m, { comentario: txt.value.trim() }); dlg.close(); dibujar(); });
}

// ------------------------------------------------------------------ guardar notas
async function guardar() {
  $('error').hidden = true;
  const falla = (t) => { $('error').textContent = t; $('error').hidden = false; window.scrollTo({ top: 0, behavior: 'smooth' }); };
  const porEval = new Map();
  for (const c of cambios.values()) {
    const ev = datos.evaluaciones.find((x) => x.id_evaluacion === c.e), a = datos.alumnos.find((x) => x.id_matricula === c.m);
    const nombre = a.apellidos + ', ' + a.nombres;
    if (c.nota === '') {
      if (original(c.e, c.m)) return falla('La nota de ' + nombre + ' en «' + ev.nombre + '» no puede quedar vacía. Escribe la nota correcta.');
      continue;
    }
    const n = Number(c.nota);
    if (!isFinite(n) || n < 0 || n > Number(ev.nota_maxima)) return falla('La nota de ' + nombre + ' en «' + ev.nombre + '» debe estar entre 0 y ' + ev.nota_maxima + '.');
    if (!porEval.has(c.e)) porEval.set(c.e, []);
    porEval.get(c.e).push({ id_matricula: c.m, nota: c.nota, comentario: c.comentario });
  }
  if (!porEval.size) return falla('No hay notas nuevas para guardar.');

  const btn = $('btnGuardar');
  ocupado(btn, true, 'Guardando…');
  let nuevas = 0, modificadas = 0;
  try {
    for (const [idEval, registros] of porEval) {
      const r = await api('profGuardarNotas', { id_evaluacion: idEval, registros: registros });
      nuevas += r.nuevas; modificadas += r.modificadas;
      registros.forEach((x) => cambios.delete(clave(idEval, x.id_matricula)));  // ya guardadas
    }
    cambios.clear();
    toast('Notas guardadas (' + nuevas + ' nuevas, ' + modificadas + ' modificadas)', 'ok');
    await cargar(false);
  } catch (err) {
    await cargar(true);                // recarga y conserva lo que no se pudo guardar
    falla(err.message + (cambios.size ? ' Lo que falta por guardar sigue en pantalla.' : ''));
  }
}

// ------------------------------------------------------------------ evaluaciones
function formularioEvaluacion(ev) {
  const editando = !!ev;
  abrirFormulario({
    titulo: editando ? 'Editar evaluación' : 'Nueva evaluación', textoOk: editando ? 'Guardar cambios' : 'Crear evaluación',
    nota: 'El peso es el porcentaje que aporta al promedio. La suma de los pesos del grupo no puede pasar de 100%.',
    campos: [
      { n: 'nombre', et: 'Nombre', req: true, max: 80, ph: 'Examen parcial', ancho: true },
      { n: 'tipo', et: 'Tipo', req: true, opciones: TIPOS.map((t) => ({ v: t, t: t })) },
      { n: 'peso', et: 'Peso (%)', req: true, tipo: 'number', min: '0.01', maxNum: 100, step: '0.01' },
      { n: 'nota_maxima', et: 'Nota máxima', tipo: 'number', min: 1, step: '0.01', ph: 'Por defecto de la academia' },
      { n: 'fecha', et: 'Fecha (opcional)', tipo: 'date' }
    ],
    valores: editando ? ev : { tipo: 'Examen' },
    enviar: async (v) => {
      if (editando) {
        const d = {};
        ['nombre', 'tipo', 'fecha'].forEach((k) => { if (v[k] !== String(ev[k] || '').slice(0, k === 'fecha' ? 10 : 999)) d[k] = v[k]; });
        if (Number(v.peso) !== Number(ev.peso)) d.peso = v.peso;
        if (v.nota_maxima !== '' && Number(v.nota_maxima) !== Number(ev.nota_maxima)) d.nota_maxima = v.nota_maxima;
        if (!Object.keys(d).length) { toast('No hay cambios que guardar'); return; }
        await api('profEditarEvaluacion', Object.assign({ id_evaluacion: ev.id_evaluacion }, d));
      } else {
        const p = { id_grupo: grupo.id_grupo };
        Object.keys(v).forEach((k) => { if (v[k] !== '') p[k] = v[k]; });
        await api('profCrearEvaluacion', p);
      }
      toast(editando ? 'Evaluación actualizada' : 'Evaluación creada', 'ok');
      await cargar(true);
    }
  });
}

async function quitarEvaluacion(ev) {
  if (!(await confirmar('¿Quitar la evaluación «' + ev.nombre + '»? Solo se puede quitar si todavía no tiene notas registradas.', { titulo: 'Quitar evaluación', textoOk: 'Quitar', peligro: true }))) return;
  try { await api('profEliminarEvaluacion', { id_evaluacion: ev.id_evaluacion }); toast('Evaluación quitada', 'ok'); await cargar(true); }
  catch (err) { toast(err.message, 'error'); }
}

iniciar();
