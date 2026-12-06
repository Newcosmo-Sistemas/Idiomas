/**
 * alumno/pagos.js — Estado de pagos del alumno (acción del servidor: aluPagos).
 */
import { api } from '../api.js';
import { exigirRol } from '../auth.js';
import { montarLayout } from '../layout.js';
import { esc } from '../ui.js';
import { fmtMoneda, fmtFecha, diasDeAtraso } from '../utils.js';

const usuario = await exigirRol('ALUMNO');
const vista = montarLayout(usuario, 'pagos', 'Mis pagos', 'Mensualidades y otros cargos');
vista.innerHTML = '<p class="cargando">Cargando…</p>';

(async function () {
  let d;
  try { d = await api('aluPagos', {}); }
  catch (err) {
    vista.innerHTML = '<div class="aviso" role="alert">' + esc(err.message) + '</div><button class="boton boton--auto" id="btnReintentar" type="button">Reintentar</button>';
    document.getElementById('btnReintentar').addEventListener('click', () => location.reload());
    return;
  }
  if (!d.pagos.length) { vista.innerHTML = '<p class="vacio">Todavía no tienes pagos registrados.</p>'; return; }

  const r = d.resumen;
  const porPagar = d.pagos.filter((p) => p.estado !== 'Pagado').sort((a, b) => String(a.fecha_vencimiento).localeCompare(String(b.fecha_vencimiento)));
  const pagados = d.pagos.filter((p) => p.estado === 'Pagado').sort((a, b) => String(b.fecha_pago).localeCompare(String(a.fecha_pago)));

  const cabecera = (extra) => '<thead><tr><th scope="col">Concepto</th><th scope="col">' + extra[0] + '</th><th scope="col" class="celda-num">Monto</th><th scope="col">' + extra[1] + '</th></tr></thead>';
  const concepto = (p) => '<td><strong>' + esc(p.concepto) + '</strong>' + (p.periodo ? '<span class="celda-sec">' + esc(p.periodo) + '</span>' : '') + '</td>';

  const filasDeuda = porPagar.map((p) => {
    const dias = p.estado === 'Vencido' ? diasDeAtraso(p.fecha_vencimiento) : 0;
    return '<tr>' + concepto(p) + '<td>' + esc(fmtFecha(p.fecha_vencimiento)) + '</td><td class="celda-num"><strong>' + esc(fmtMoneda(p.monto)) + '</strong></td>' +
      '<td><span class="estado ' + (p.estado === 'Vencido' ? 'estado--vencido' : 'estado--pendiente') + '">' + esc(p.estado) + '</span>' +
      (dias ? '<span class="celda-sec">' + dias + (dias === 1 ? ' día' : ' días') + ' de atraso</span>' : '') + '</td></tr>';
  }).join('');
  const filasPagadas = pagados.map((p) =>
    '<tr>' + concepto(p) + '<td>' + esc(fmtFecha(p.fecha_pago)) + '</td><td class="celda-num"><strong>' + esc(fmtMoneda(p.monto)) + '</strong></td>' +
    '<td>' + esc(p.metodo_pago) + (p.nro_comprobante ? '<span class="celda-sec">Comprobante ' + esc(p.nro_comprobante) + '</span>' : '') + '</td></tr>').join('');

  vista.innerHTML =
    (r.vencido > 0 ? '<div class="aviso" role="status">Tienes <strong>' + esc(fmtMoneda(r.vencido)) + '</strong> en pagos vencidos. Acércate a la academia para regularizarlos.</div>' : '') +
    '<div class="cifras"><div class="cifra"><span class="cifra__valor cifra__valor--moneda">' + esc(fmtMoneda(r.pagado)) + '</span><span class="cifra__texto">Pagado</span></div>' +
    '<div class="cifra"><span class="cifra__valor cifra__valor--moneda">' + esc(fmtMoneda(r.pendiente)) + '</span><span class="cifra__texto">Por pagar</span></div>' +
    '<div class="cifra' + (r.vencido > 0 ? ' cifra--alerta' : '') + '"><span class="cifra__valor cifra__valor--moneda">' + esc(fmtMoneda(r.vencido)) + '</span><span class="cifra__texto">Vencido</span></div></div>' +
    '<section class="seccion seccion--ancha"><h2>Por pagar</h2>' + (porPagar.length
      ? '<div class="tabla-contenedor"><table class="tabla"><caption class="solo-lector">Pagos por pagar</caption>' + cabecera(['Vence', 'Estado']) + '<tbody>' + filasDeuda + '</tbody></table></div>'
      : '<p class="vacio">No tienes pagos pendientes. ¡Estás al día!</p>') + '</section>' +
    '<section class="seccion seccion--ancha" style="margin-top:2.5rem"><h2>Historial de pagos</h2>' + (pagados.length
      ? '<div class="tabla-contenedor"><table class="tabla"><caption class="solo-lector">Historial de pagos</caption>' + cabecera(['Pagado el', 'Método']) + '<tbody>' + filasPagadas + '</tbody></table></div>'
      : '<p class="vacio">Aún no tienes pagos realizados.</p>') + '</section>' +
    '<p class="campo__nota" style="margin-top:1.5rem">Los pagos los registra la administración de la academia. Si ya pagaste y no aparece aquí, consulta en la academia.</p>';
})();
