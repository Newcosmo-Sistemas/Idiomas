/**
 * admin/dashboard.js — Panel del administrador (acción del servidor: "dashboard")
 */
import { CONFIG } from '../config.js';
import { api } from '../api.js';
import { exigirRol } from '../auth.js';
import { montarLayout } from '../layout.js';
import { esc } from '../ui.js';
import { fmtMoneda, fmtMonedaCorta, mesCorto } from '../utils.js';

const usuario = await exigirRol('ADMIN');
const hoy = new Date().toLocaleDateString('es-PE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const vista = montarLayout(usuario, 'panel', 'Panel', 'Resumen al ' + hoy);

async function cargar() {
  vista.innerHTML = '<p class="cargando">Cargando datos…</p>';
  try {
    dibujar(await api('dashboard'));
  } catch (err) {
    vista.innerHTML =
      '<div class="aviso" role="alert">' + esc(err.message) + '</div>' +
      '<button class="boton boton--auto" id="btnReintentar" type="button">Reintentar</button>';
    document.getElementById('btnReintentar').addEventListener('click', cargar);
  }
}

function dibujar(d) {
  const ruta = (p) => esc(CONFIG.ROOT + p);

  const cifras = [
    ['Alumnos activos', d.alumnos_activos], ['Profesores activos', d.profesores_activos],
    ['Grupos activos', d.grupos_activos], ['Matrículas activas', d.matriculas_activas]
  ].map((c) => '<div class="cifra"><span class="cifra__valor">' + esc(c[1]) + '</span><span class="cifra__texto">' + esc(c[0]) + '</span></div>').join('');

  const hayVencido = d.pagos_vencidos > 0;
  const cobranza =
    '<dl class="libro">' +
      '<div class="libro__fila"><dt>Cobrado este mes</dt><dd>' + esc(fmtMoneda(d.cobrado_mes_actual)) + '</dd></div>' +
      '<div class="libro__fila"><dt>Por cobrar<small>' + esc(d.pagos_pendientes) + ' pago(s) dentro del plazo</small></dt><dd>' + esc(fmtMoneda(d.pendiente_total)) + '</dd></div>' +
      '<div class="libro__fila' + (hayVencido ? ' libro__fila--alerta' : '') + '"><dt>Vencido<small>' + esc(d.pagos_vencidos) + ' pago(s) de ' + esc(d.alumnos_con_deuda_vencida) + ' alumno(s)</small></dt><dd>' + esc(fmtMoneda(d.vencido_total)) + '</dd></div>' +
    '</dl>' +
    (hayVencido ? '<p class="seccion__pie"><a class="enlace" href="' + ruta('admin/pagos.html?estado=Vencido') + '">Ver pagos vencidos</a></p>' : '');

  const max = Math.max.apply(null, d.ingresos_6_meses.map((x) => x.monto).concat([1]));
  const resumenIngresos = d.ingresos_6_meses.map((x) => mesCorto(x.mes) + ': ' + fmtMonedaCorta(x.monto)).join(', ');
  const barras =
    '<div class="barras" role="img" aria-label="Ingresos cobrados por mes. ' + esc(resumenIngresos) + '">' +
    d.ingresos_6_meses.map((x, i) => {
      const alto = x.monto > 0 ? Math.max(4, Math.round((x.monto / max) * 100)) : 0;
      const actual = i === d.ingresos_6_meses.length - 1;
      return '<div class="barras__col"><span class="barras__valor">' + esc(fmtMonedaCorta(x.monto)) + '</span>' +
        '<span class="barras__barra' + (actual ? ' barras__barra--actual' : '') + '" style="height:' + alto + '%"></span>' +
        '<span class="barras__mes">' + esc(mesCorto(x.mes)) + '</span></div>';
    }).join('') + '</div>';

  const maxCurso = Math.max.apply(null, d.alumnos_por_curso.map((x) => x.alumnos).concat([1]));
  const cursos = d.alumnos_por_curso.length
    ? '<ul class="lista-barras">' + d.alumnos_por_curso.map((c) =>
        '<li><span class="lista-barras__nombre">' + esc(c.curso) + '</span>' +
        '<span class="lista-barras__pista"><span class="lista-barras__relleno" style="width:' + Math.round((c.alumnos / maxCurso) * 100) + '%"></span></span>' +
        '<span class="lista-barras__valor">' + esc(c.alumnos) + '</span></li>').join('') + '</ul>'
    : '<p class="vacio">Aún no hay matrículas activas. <a class="enlace" href="' + ruta('admin/matriculas.html') + '">Matricula a tus primeros alumnos</a>.</p>';

  const a = d.asistencia_30_dias;
  const asistencia = a.porcentaje_asistencia === null
    ? '<p class="vacio">Todavía no hay asistencia registrada en los últimos 30 días.</p>'
    : '<p class="asistencia__valor">' + esc(String(a.porcentaje_asistencia).replace('.', ',')) + '%</p>' +
      '<p class="asistencia__detalle">' + esc(a.presentes) + ' presentes, ' + esc(a.tardanzas) + ' con tardanza y ' + esc(a.ausentes) + ' ausentes. La tardanza cuenta como asistencia.</p>';

  vista.innerHTML =
    '<div class="cifras">' + cifras + '</div>' +
    '<div class="rejilla">' +
      '<section class="seccion"><h2>Cobranza</h2>' + cobranza + '</section>' +
      '<section class="seccion"><h2>Ingresos cobrados, últimos 6 meses</h2>' + barras + '</section>' +
      '<section class="seccion"><h2>Alumnos por curso</h2>' + cursos + '</section>' +
      '<section class="seccion"><h2>Asistencia, últimos 30 días</h2>' + asistencia + '</section>' +
    '</div>';
}

cargar();
