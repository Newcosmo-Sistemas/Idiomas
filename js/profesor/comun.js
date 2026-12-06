/**
 * profesor/comun.js — Utilidades compartidas por las pantallas del profesor.
 */
import { api } from '../api.js';
import { esc } from '../ui.js';
import { ABREV } from '../utils.js';

export { DIAS_SEMANA, ABREV, diaDe } from '../utils.js';

export function parametro(nombre) { return new URLSearchParams(location.search).get(nombre); }

/** Grupos activos del profesor de la sesión (el servidor filtra por su perfil). */
export function cargarGruposActivos() { return api('profMisGrupos', { estado: 'Activo' }); }

export function opcionesGrupos(grupos) {
  return grupos.slice().sort((a, b) => String(a.codigo).localeCompare(String(b.codigo), 'es'))
    .map((g) => '<option value="' + esc(g.id_grupo) + '">' + esc(g.codigo) + ' · ' + esc(g.curso_nombre) + '</option>').join('');
}

export function chipsHorario(g) {
  if (!g.horarios || !g.horarios.length) return '<span class="celda-sec">Sin horario</span>';
  return g.horarios.map((h) => '<span class="chip-horario">' + esc(ABREV[h.dia_semana] || h.dia_semana) + ' ' + esc(h.hora_inicio) + '–' + esc(h.hora_fin) + '</span>').join(' ');
}
