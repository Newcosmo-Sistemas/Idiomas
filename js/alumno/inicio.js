/**
 * alumno/inicio.js — Resumen personal: próxima clase, pagos, asistencia y promedios.
 * Acciones del servidor (solo lectura): aluHorario, aluPagos, aluAsistencia, aluNotas.
 * El servidor decide de quién son los datos a partir de la sesión; aquí nunca se envía un ID de alumno.
 */
import { api } from '../api.js';
import { exigirRol } from '../auth.js';
import { montarLayout } from '../layout.js';
import { esc } from '../ui.js';
import { fmtMoneda, fmtFecha, DIAS_SEMANA, diasDeAtraso } from '../utils.js';

const usuario = await exigirRol('ALUMNO');
const primerNombre = String(usuario.nombre || '').split(' ')[0] || 'bienvenido';
const hoyTxt = new Date().toLocaleDateString('es-PE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const vista = montarLayout(usuario, 'inicio', 'Hola, ' + primerNombre, hoyTxt);
vista.innerHTML = '<p class="cargando">Cargando tu información…</p>';

const fallo = (m) => '<div class="aviso" role="alert">' + esc(m) + '</div>';
const val = (r) => (r.status === 'fulfilled' ? r.value : null);
const msg = (r) => (r.reason && r.reason.message) || 'No se pudo cargar esta sección.';

/** Próxima clase (o la que está en curso) a partir de los horarios de todos los grupos. */
function proximaClase(grupos) {
  const ahora = new Date(), mins = ahora.getHours() * 60 + ahora.getMinutes(), hoy = ahora.getDay();
  const aMin = (t) => { const p = String(t).split(':'); return Number(p[0]) * 60 + Number(p[1]); };
  let mejor = null;
  grupos.forEach((g) => g.horarios.forEach((h) => {
    const ini = aMin(h.hora_inicio), fin = aMin(h.hora_fin);
    let dias = (DIAS_SEMANA.indexOf(h.dia_semana) - hoy + 7) % 7, enCurso = false;
    if (dias === 0 && ini <= mins) { if (mins < fin) enCurso = true; else dias = 7; }
    const clave = enCurso ? -1 : dias * 1440 + ini;
    if (!mejor || clave < mejor.clave) mejor = { clave: clave, dias: dias, enCurso: enCurso, g: g, h: h };
  }));
  return mejor;
}

function bloqueClase(grupos) {
  const c = proximaClase(grupos);
  if (!c) return '<p class="vacio">Todavía no tienes clases programadas. Si ya te matriculaste, consulta en la academia.</p>';
  const cuando = c.enCurso ? 'Ahora' : (c.dias === 0 ? 'Hoy' : (c.dias === 1 ? 'Mañana' : c.h.dia_semana));
  return '<div class="destacado"><p class="destacado__cuando">' + esc(c.enCurso ? 'Tu clase está en curso' : 'Tu próxima clase') + '</p>' +
    '<p class="destacado__hora">' + esc(cuando) + ', ' + esc(c.h.hora_inicio) + ' a ' + esc(c.h.hora_fin) + '</p>' +
    '<p class="destacado__detalle">' + esc(c.g.curso_nombre) + ' · ' + esc(c.g.codigo) + (c.h.aula ? ' · Aula ' + esc(c.h.aula) : '') + (c.g.profesor_nombre ? ' · Prof. ' + esc(c.g.profesor_nombre) : '') + '</p></div>';
}

function bloquePagos(p) {
  const r = p.resumen;
  const pend = p.pagos.filter((x) => x.estado === 'Pendiente').sort((a, b) => String(a.fecha_vencimiento).localeCompare(String(b.fecha_vencimiento)));
  const venc = p.pagos.filter((x) => x.estado === 'Vencido');
  let estado;
  if (venc.length) {
    const dias = Math.max.apply(null, venc.map((x) => diasDeAtraso(x.fecha_vencimiento)));
    estado = '<p class="pagos-estado pagos-estado--alerta">Tienes ' + esc(fmtMoneda(r.vencido)) + ' vencidos</p><p class="asistencia__detalle">' + venc.length + (venc.length === 1 ? ' pago' : ' pagos') + ', el más antiguo con ' + dias + (dias === 1 ? ' día' : ' días') + ' de atraso.</p>';
  } else if (pend.length) {
    estado = '<p class="pagos-estado">Por pagar: ' + esc(fmtMoneda(r.pendiente)) + '</p><p class="asistencia__detalle">Tu próximo vencimiento es el ' + esc(fmtFecha(pend[0].fecha_vencimiento)) + ' (' + esc(fmtMoneda(pend[0].monto)) + ').</p>';
  } else {
    estado = '<p class="pagos-estado pagos-estado--ok">Estás al día</p><p class="asistencia__detalle">No tienes pagos pendientes.</p>';
  }
  return estado + '<p class="seccion__pie"><a class="enlace" href="pagos.html">Ver todos mis pagos</a></p>';
}

function bloqueAsistencia(a) {
  // Se calcula a partir de los registros, igual que en la pantalla de asistencia
  const c = { Presente: 0, Tardanza: 0, Ausente: 0 };
  a.registros.forEach((r) => { if (c[r.estado] !== undefined) c[r.estado]++; });
  const total = c.Presente + c.Tardanza + c.Ausente;
  if (!total) return '<p class="vacio">Todavía no hay asistencia registrada.</p>';
  const pct = Math.round(((c.Presente + c.Tardanza) / total) * 1000) / 10;
  return '<p class="asistencia__valor">' + esc(String(pct).replace('.', ',')) + '%</p>' +
    '<p class="asistencia__detalle">' + c.Presente + ' presentes, ' + c.Tardanza + ' con tardanza y ' + c.Ausente + ' ausentes. La tardanza cuenta como asistencia.</p>' +
    '<p class="seccion__pie"><a class="enlace" href="asistencia.html">Ver mi historial</a></p>';
}

function bloqueNotas(n) {
  if (!n.length) return '<p class="vacio">Todavía no tienes cursos con notas.</p>';
  return '<ul class="lista-notas">' + n.map((c) => {
    const prom = c.promedio === null ? 'Sin notas aún' : String(c.promedio).replace('.', ',');
    return '<li><span><strong>' + esc(c.curso_nombre) + '</strong><span class="celda-sec">' + esc(c.grupo_codigo) + '</span></span><span class="lista-notas__valor">' + esc(prom) + '</span></li>';
  }).join('') + '</ul><p class="seccion__pie"><a class="enlace" href="notas.html">Ver el detalle de mis notas</a></p>';
}

(async function () {
  const r = await Promise.allSettled([api('aluHorario', {}), api('aluPagos', {}), api('aluAsistencia', {}), api('aluNotas', {})]);
  const hor = val(r[0]), pag = val(r[1]), asi = val(r[2]), not = val(r[3]);
  vista.innerHTML =
    '<section class="seccion seccion--ancha">' + (hor ? bloqueClase(hor) : fallo(msg(r[0]))) + '</section>' +
    '<div class="rejilla" style="margin-top:2.5rem">' +
      '<section class="seccion"><h2>Mis pagos</h2>' + (pag ? bloquePagos(pag) : fallo(msg(r[1]))) + '</section>' +
      '<section class="seccion"><h2>Mi asistencia</h2>' + (asi ? bloqueAsistencia(asi) : fallo(msg(r[2]))) + '</section>' +
      '<section class="seccion"><h2>Mis promedios</h2>' + (not ? bloqueNotas(not) : fallo(msg(r[3]))) + '</section>' +
      '<section class="seccion"><h2>Mi horario</h2><p class="asistencia__detalle">Consulta tus clases de la semana, con el profesor y el aula de cada una.</p><p class="seccion__pie"><a class="enlace" href="horario.html">Ver mi horario</a></p></section>' +
    '</div>';
})();
