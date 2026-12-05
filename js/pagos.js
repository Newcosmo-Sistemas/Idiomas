/**
 * admin/pagos.js — Cobranza: registrar cobros, revisar pendientes y vencidos.
 * Acciones del servidor: listarPagos, marcarPagado, revertirPago, eliminarPago,
 * registrarCargo, listarMatriculas.
 */
import { api } from '../api.js';
import { exigirRol } from '../auth.js';
import { montarLayout } from '../layout.js';
import { esc, toast, confirmar, abrirFormulario } from '../ui.js';
import { fmtMoneda, fmtFecha, debounce, opcionesMeses, hoyISO, diasDeAtraso } from '../utils.js';

const METODOS = ['Efectivo', 'Transferencia', 'Yape', 'Plin', 'Tarjeta', 'Otro'];
const PASO = 100; // filas que se muestran por vez

const usuario = await exigirRol('ADMIN');
const vista = montarLayout(usuario, 'pagos', 'Pagos', 'Cobranza de mensualidades y otros cargos');

// El Panel enlaza aquí con ?estado=Vencido
const pedido = new URLSearchParams(location.search).get('estado');
const filtro = { estado: ['Pendiente', 'Vencido', 'Pagado'].indexOf(pedido) > -1 ? pedido : 'Deuda', q: '', periodo: '' };
let pagos = [];
let visibles = PASO;

vista.innerHTML =
  '<div class="herramientas">' +
    '<div class="campo campo--busqueda"><label for="fBuscar">Buscar</label><input class="entrada" id="fBuscar" type="search" placeholder="Alumno, concepto o comprobante" autocomplete="off"></div>' +
    '<div class="campo"><label for="fEstado">Mostrar</label><select class="entrada" id="fEstado">' +
      '<option value="Deuda">Por cobrar</option><option value="Pendiente">Pendientes</option><option value="Vencido">Vencidos</option><option value="Pagado">Pagados</option><option value="">Todos</option></select></div>' +
    '<div class="campo"><label for="fPeriodo">Periodo</label><select class="entrada" id="fPeriodo"><option value="">Todos</option></select></div>' +
    '<button class="boton boton--auto" id="btnCargo" type="button">Nuevo cargo</button>' +
  '</div>' +
  '<div id="cifras" class="cifras" aria-live="polite"></div>' +
  '<p class="conteo" id="conteo" aria-live="polite"></p><div id="zona"><p class="cargando">Cargando…</p></div>';

const $ = (id) => document.getElementById(id);
$('fEstado').value = filtro.estado;

// ------------------------------------------------------------------ carga
async function cargar() {
  try {
    pagos = await api('listarPagos', { limite: 2000 });
    const periodos = Array.from(new Set(pagos.map((p) => p.periodo).filter(Boolean))).sort().reverse();
    $('fPeriodo').innerHTML = '<option value="">Todos</option>' + periodos.map((p) => '<option value="' + esc(p) + '">' + esc(p) + '</option>').join('');
    $('fPeriodo').value = filtro.periodo;
    dibujar();
  } catch (err) {
    $('zona').innerHTML = '<div class="aviso" role="alert">' + esc(err.message) + '</div><button class="boton boton--auto" id="btnReintentar" type="button">Reintentar</button>';
    $('btnReintentar').addEventListener('click', cargar);
  }
}

// ------------------------------------------------------------------ lista
function dibujar() {
  const q = filtro.q.trim().toLowerCase();
  // Las cifras respetan búsqueda y periodo, pero no el filtro de estado (así siempre ves el panorama completo)
  const base = pagos
    .filter((p) => !filtro.periodo || p.periodo === filtro.periodo)
    .filter((p) => !q || (p.alumno_nombre + ' ' + p.concepto + ' ' + p.nro_comprobante + ' ' + p.periodo).toLowerCase().indexOf(q) > -1);

  const suma = (est) => base.filter((p) => p.estado === est).reduce((s, p) => s + (Number(p.monto) || 0), 0);
  const n = (est) => base.filter((p) => p.estado === est).length;
  $('cifras').innerHTML =
    cifra(fmtMoneda(suma('Pagado')), 'Cobrado · ' + n('Pagado') + ' pagos', '') +
    cifra(fmtMoneda(suma('Pendiente')), 'Por cobrar · ' + n('Pendiente') + ' pagos', '') +
    cifra(fmtMoneda(suma('Vencido')), 'Vencido · ' + n('Vencido') + ' pagos', n('Vencido') ? ' cifra--alerta' : '');

  const deuda = filtro.estado === 'Deuda' || filtro.estado === 'Pendiente' || filtro.estado === 'Vencido';
  const lista = base
    .filter((p) => !filtro.estado || (filtro.estado === 'Deuda' ? p.estado !== 'Pagado' : p.estado === filtro.estado))
    .sort((a, b) => (deuda ? 1 : -1) * String(a.fecha_vencimiento).localeCompare(String(b.fecha_vencimiento)));

  $('conteo').textContent = lista.length + ' ' + (lista.length === 1 ? 'pago' : 'pagos');
  if (!lista.length) {
    $('zona').innerHTML = '<p class="vacio">' + (pagos.length
      ? (filtro.estado === 'Deuda' ? 'No hay pagos por cobrar con estos filtros. ¡Todo al día!' : 'Ningún pago coincide con los filtros.')
      : 'Aún no hay pagos. Se crean al matricular a un alumno con «Generar las mensualidades» o con «Nuevo cargo».') + '</p>';
    return;
  }

  const filas = lista.slice(0, visibles).map((p) => {
    const nombre = p.alumno_nombre + ' · ' + p.concepto + (p.periodo ? ' ' + p.periodo : '');
    const id = esc(p.id_pago);
    let estado, detalle = '', acciones;
    if (p.estado === 'Pagado') {
      estado = '<span class="estado estado--activo">Pagado</span>';
      detalle = esc(fmtFecha(p.fecha_pago)) + '<span class="celda-sec">' + esc(p.metodo_pago) + (p.nro_comprobante ? ' · ' + esc(p.nro_comprobante) : '') + '</span>';
      acciones = '<button class="btn-link" type="button" data-a="revertir" data-id="' + id + '" aria-label="Revertir pago de ' + esc(nombre) + '">Revertir</button>';
    } else {
      const dias = p.estado === 'Vencido' ? diasDeAtraso(p.fecha_vencimiento) : 0;
      estado = '<span class="estado ' + (p.estado === 'Vencido' ? 'estado--vencido' : 'estado--pendiente') + '">' + esc(p.estado) + '</span>' +
        (dias ? '<span class="celda-sec">' + dias + (dias === 1 ? ' día' : ' días') + ' de atraso</span>' : '');
      acciones =
        '<button class="btn-link" type="button" data-a="cobrar" data-id="' + id + '" aria-label="Cobrar ' + esc(nombre) + '">Cobrar</button>' +
        '<button class="btn-link btn-link--peligro" type="button" data-a="eliminar" data-id="' + id + '" aria-label="Eliminar cargo ' + esc(nombre) + '">Eliminar</button>';
    }
    return '<tr><td><strong>' + esc(p.alumno_nombre) + '</strong></td>' +
      '<td>' + esc(p.concepto) + (p.periodo ? '<span class="celda-sec">' + esc(p.periodo) + '</span>' : '') + '</td>' +
      '<td>' + esc(fmtFecha(p.fecha_vencimiento)) + '</td>' +
      '<td class="celda-num"><strong>' + esc(fmtMoneda(p.monto)) + '</strong></td>' +
      '<td>' + estado + '</td><td>' + detalle + '</td>' +
      '<td class="tabla__acciones">' + acciones + '</td></tr>';
  }).join('');

  $('zona').innerHTML =
    '<div class="tabla-contenedor"><table class="tabla"><caption class="solo-lector">Lista de pagos</caption><thead><tr>' +
    '<th scope="col">Alumno</th><th scope="col">Concepto</th><th scope="col">Vence</th><th scope="col" class="celda-num">Monto</th><th scope="col">Estado</th><th scope="col">Cobro</th><th scope="col"><span class="solo-lector">Acciones</span></th>' +
    '</tr></thead><tbody>' + filas + '</tbody></table></div>' +
    (lista.length > visibles ? '<p class="seccion__pie"><button class="boton boton--sec boton--auto" id="btnMas" type="button">Mostrar más (' + (lista.length - visibles) + ' restantes)</button></p>' : '');
  const mas = $('btnMas');
  if (mas) mas.addEventListener('click', () => { visibles += PASO; dibujar(); });
}

function cifra(valor, texto, extra) {
  return '<div class="cifra' + extra + '"><span class="cifra__valor cifra__valor--moneda">' + esc(valor) + '</span><span class="cifra__texto">' + esc(texto) + '</span></div>';
}

// ------------------------------------------------------------------ acciones
function cobrar(p) {
  abrirFormulario({
    titulo: 'Registrar cobro',
    nota: p.alumno_nombre + ' · ' + p.concepto + (p.periodo ? ' ' + p.periodo : '') + ' · ' + fmtMoneda(p.monto),
    textoOk: 'Registrar cobro',
    campos: [
      { n: 'metodo_pago', et: 'Método de pago', req: true, opciones: METODOS.map((m) => ({ v: m, t: m })) },
      { n: 'fecha_pago', et: 'Fecha del pago', req: true, tipo: 'date', maxNum: hoyISO() },
      { n: 'nro_comprobante', et: 'N.º de comprobante (opcional)', max: 40, ph: 'B001-000123', ancho: true }
    ],
    valores: { metodo_pago: 'Efectivo', fecha_pago: hoyISO() },
    enviar: async (v) => {
      const body = { id_pago: p.id_pago, metodo_pago: v.metodo_pago, fecha_pago: v.fecha_pago };
      if (v.nro_comprobante) body.nro_comprobante = v.nro_comprobante;
      await api('marcarPagado', body);
      toast('Cobro registrado', 'ok');
      await cargar();
    }
  });
}

async function revertir(p) {
  const ok = await confirmar('¿Revertir el cobro de ' + p.alumno_nombre + ' (' + p.concepto + ' ' + p.periodo + ', ' + fmtMoneda(p.monto) + ')? Volverá a estar pendiente y se borrarán el método y el comprobante registrados.', { titulo: 'Revertir cobro', textoOk: 'Revertir', peligro: true });
  if (!ok) return;
  try { await api('revertirPago', { id_pago: p.id_pago }); toast('Cobro revertido', 'ok'); await cargar(); }
  catch (err) { toast(err.message, 'error'); }
}

async function eliminar(p) {
  const ok = await confirmar('¿Eliminar este cargo de ' + fmtMoneda(p.monto) + ' (' + p.concepto + ' ' + p.periodo + ') de ' + p.alumno_nombre + '? Úsalo si no corresponde cobrarlo, por ejemplo tras retirar al alumno. No se puede deshacer.', { titulo: 'Eliminar cargo', textoOk: 'Eliminar', peligro: true });
  if (!ok) return;
  try { await api('eliminarPago', { id_pago: p.id_pago }); toast('Cargo eliminado', 'ok'); await cargar(); }
  catch (err) { toast(err.message, 'error'); }
}

async function nuevoCargo() {
  let mats;
  try { mats = await api('listarMatriculas', { estado: 'Activa' }); }
  catch (err) { toast(err.message, 'error'); return; }
  if (!mats.length) { toast('Primero matricula a un alumno en un grupo.', 'error'); return; }
  mats.sort((a, b) => String(a.alumno_nombre).localeCompare(String(b.alumno_nombre), 'es'));

  abrirFormulario({
    titulo: 'Nuevo cargo',
    nota: 'Para cobros sueltos (matrícula, material, certificado…). Las mensualidades se generan al matricular.',
    textoOk: 'Crear cargo',
    campos: [
      { n: 'id_matricula', et: 'Alumno y grupo', req: true, ancho: true, opciones: mats.map((m) => ({ v: m.id_matricula, t: m.alumno_nombre + ' · ' + m.grupo_codigo })) },
      { n: 'concepto', et: 'Concepto', req: true, max: 80, ph: 'Material, Certificado…' },
      { n: 'monto', et: 'Monto (S/)', req: true, tipo: 'number', min: '0.01', step: '0.01' },
      { n: 'fecha_vencimiento', et: 'Fecha de vencimiento', req: true, tipo: 'date' },
      { n: 'periodo', et: 'Periodo (opcional)', opciones: [{ v: '', t: 'Sin periodo' }].concat(opcionesMeses(6, 12)) }
    ],
    valores: { fecha_vencimiento: hoyISO() },
    enviar: async (v) => {
      const body = { id_matricula: v.id_matricula, concepto: v.concepto, monto: v.monto, fecha_vencimiento: v.fecha_vencimiento };
      if (v.periodo) body.periodo = v.periodo;
      await api('registrarCargo', body);
      toast('Cargo creado', 'ok');
      await cargar();
    }
  });
}

// ------------------------------------------------------------------ eventos
$('zona').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-a]'); if (!b) return;
  const p = pagos.find((x) => x.id_pago === b.dataset.id); if (!p) return;
  if (b.dataset.a === 'cobrar') cobrar(p);
  else if (b.dataset.a === 'revertir') revertir(p);
  else eliminar(p);
});
$('btnCargo').addEventListener('click', nuevoCargo);
$('fBuscar').addEventListener('input', debounce((e) => { filtro.q = e.target.value; visibles = PASO; dibujar(); }, 150));
$('fEstado').addEventListener('change', (e) => { filtro.estado = e.target.value; visibles = PASO; dibujar(); });
$('fPeriodo').addEventListener('change', (e) => { filtro.periodo = e.target.value; visibles = PASO; dibujar(); });

cargar();
