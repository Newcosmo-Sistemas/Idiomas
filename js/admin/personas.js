/**
 * admin/personas.js — Pantalla de gestión reutilizable para Alumnos y Profesores.
 * Cada página solo aporta su configuración (campos, nombres de acciones del servidor).
 */
import { api } from '../api.js';
import { exigirRol } from '../auth.js';
import { montarLayout } from '../layout.js';
import { esc, ocupado, toast, abrirModal, confirmar, mostrarCredenciales } from '../ui.js';
import { fmtFecha, debounce } from '../utils.js';

export async function iniciarPersonas(cfg) {
  const usuario = await exigirRol('ADMIN');
  const vista = montarLayout(usuario, cfg.menuId, cfg.plural, cfg.subtitulo);
  let datos = [];
  const filtro = { estado: 'Activo', q: '' };

  vista.innerHTML =
    '<div class="herramientas">' +
      '<div class="campo campo--busqueda"><label for="fBuscar">Buscar</label>' +
        '<input class="entrada" id="fBuscar" type="search" placeholder="Nombre, documento o correo" autocomplete="off"></div>' +
      '<div class="campo"><label for="fEstado">Mostrar</label>' +
        '<select class="entrada" id="fEstado"><option value="Activo">Activos</option><option value="Inactivo">Inactivos</option><option value="">Todos</option></select></div>' +
      '<button class="boton boton--auto" id="btnNuevo" type="button">Nuevo ' + esc(cfg.singular) + '</button>' +
    '</div>' +
    '<p class="conteo" id="conteo" aria-live="polite"></p>' +
    '<div id="zonaLista"><p class="cargando">Cargando…</p></div>';

  const $ = (id) => document.getElementById(id);

  async function cargar() {
    try {
      datos = await api(cfg.acciones.listar, {});
      dibujar();
    } catch (err) {
      $('zonaLista').innerHTML = '<div class="aviso" role="alert">' + esc(err.message) + '</div>' +
        '<button class="boton boton--auto" id="btnReintentar" type="button">Reintentar</button>';
      $('btnReintentar').addEventListener('click', cargar);
    }
  }

  function filtrados() {
    const q = filtro.q.trim().toLowerCase();
    return datos
      .filter((p) => !filtro.estado || p.estado === filtro.estado)
      .filter((p) => !q || (p.nombres + ' ' + p.apellidos + ' ' + p.dni + ' ' + p.email).toLowerCase().indexOf(q) > -1)
      .sort((a, b) => (a.apellidos + a.nombres).localeCompare(b.apellidos + b.nombres, 'es'));
  }

  function dibujar() {
    const lista = filtrados();
    $('conteo').textContent = lista.length + ' ' + (lista.length === 1 ? cfg.singular : cfg.plural.toLowerCase());
    if (!lista.length) {
      $('zonaLista').innerHTML = '<p class="vacio">' + (datos.length
        ? 'Ningún ' + esc(cfg.singular) + ' coincide con lo que buscas.'
        : 'Aún no hay ' + esc(cfg.plural.toLowerCase()) + '. Crea el primero con «Nuevo ' + esc(cfg.singular) + '».') + '</p>';
      return;
    }
    const filas = lista.map((p) => {
      const nombre = p.apellidos + ', ' + p.nombres;
      const activo = p.estado === 'Activo';
      return '<tr>' +
        '<td data-et="Nombre"><strong>' + esc(nombre) + '</strong></td>' +
        '<td data-et="Documento">' + esc(p.dni) + '</td>' +
        '<td data-et="Correo">' + esc(p.email) + '</td>' +
        '<td data-et="Teléfono">' + esc(p.telefono) + '</td>' +
        '<td data-et="Estado"><span class="estado ' + (activo ? 'estado--activo' : 'estado--inactivo') + '">' + esc(p.estado) + '</span></td>' +
        '<td class="tabla__acciones">' +
          '<button class="btn-link" type="button" data-a="editar" data-id="' + esc(p[cfg.idCampo]) + '" aria-label="Editar a ' + esc(nombre) + '">Editar</button>' +
          '<button class="btn-link" type="button" data-a="clave" data-id="' + esc(p[cfg.idCampo]) + '" aria-label="Restablecer contraseña de ' + esc(nombre) + '">Restablecer clave</button>' +
          '<button class="btn-link' + (activo ? ' btn-link--peligro' : '') + '" type="button" data-a="estado" data-id="' + esc(p[cfg.idCampo]) + '" aria-label="' + (activo ? 'Inactivar a ' : 'Reactivar a ') + esc(nombre) + '">' + (activo ? 'Inactivar' : 'Reactivar') + '</button>' +
        '</td></tr>';
    }).join('');
    $('zonaLista').innerHTML =
      '<div class="tabla-contenedor"><table class="tabla"><caption class="solo-lector">Lista de ' + esc(cfg.plural.toLowerCase()) + '</caption>' +
      '<thead><tr><th scope="col">Nombre</th><th scope="col">Documento</th><th scope="col">Correo</th><th scope="col">Teléfono</th><th scope="col">Estado</th><th scope="col"><span class="solo-lector">Acciones</span></th></tr></thead>' +
      '<tbody>' + filas + '</tbody></table></div>';
  }

  // ---------- Formulario crear / editar ----------
  function abrirFormulario(registro) {
    const editando = !!registro;
    const campos = cfg.campos.map((c) => {
      let valor = registro && registro[c.n] !== undefined && registro[c.n] !== null ? String(registro[c.n]) : '';
      if (c.tipo === 'date') valor = valor.slice(0, 10);
      return '<div class="campo' + (c.ancho ? ' campo--ancho' : '') + '">' +
        '<label for="f_' + c.n + '">' + esc(c.et) + (c.req ? ' <span aria-hidden="true">*</span>' : '') + '</label>' +
        '<input class="entrada" id="f_' + c.n + '" name="' + c.n + '" type="' + (c.tipo || 'text') + '" value="' + esc(valor) + '"' +
        (c.req ? ' required aria-required="true"' : '') + (c.max ? ' maxlength="' + c.max + '"' : '') +
        (c.auto ? ' autocomplete="' + c.auto + '"' : ' autocomplete="off"') + '></div>';
    }).join('');

    const caja = document.createElement('div');
    caja.innerHTML =
      '<div class="aviso" role="alert" hidden></div>' +
      '<form novalidate><div class="form-rejilla">' + campos + '</div>' +
      (editando ? '' : '<p class="campo__nota">Se creará su acceso al sistema y recibirás una contraseña temporal para entregársela.</p>') +
      '<div class="acciones-form"><button class="boton boton--sec boton--auto" type="button" data-a="cancelar">Cancelar</button>' +
      '<button class="boton boton--auto" type="submit">' + (editando ? 'Guardar cambios' : 'Crear ' + esc(cfg.singular)) + '</button></div></form>';
    const dlg = abrirModal((editando ? 'Editar ' : 'Nuevo ') + cfg.singular, caja, { ancho: true });
    const form = caja.querySelector('form'), aviso = caja.querySelector('.aviso');
    caja.querySelector('[data-a="cancelar"]').addEventListener('click', () => dlg.close());
    form.querySelector('input').focus();

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      aviso.hidden = true;
      const payload = {};
      cfg.campos.forEach((c) => { payload[c.n] = form.elements[c.n].value.trim(); });
      const falta = cfg.campos.find((c) => c.req && !payload[c.n]);
      if (falta) { aviso.textContent = 'Completa el campo: ' + falta.et; aviso.hidden = false; form.elements[falta.n].focus(); return; }
      if (editando) payload[cfg.idCampo] = registro[cfg.idCampo];

      const btn = form.querySelector('[type="submit"]');
      ocupado(btn, true, 'Guardando…');
      try {
        const res = await api(editando ? cfg.acciones.editar : cfg.acciones.crear, payload);
        dlg.close();
        await cargar();
        if (editando) toast('Cambios guardados', 'ok');
        else mostrarCredenciales({ titulo: cfg.singular.charAt(0).toUpperCase() + cfg.singular.slice(1) + ' creado', email: res.registro.email, clave: res.claveTemporal });
      } catch (err) {
        aviso.textContent = err.message; aviso.hidden = false;
      } finally { ocupado(btn, false); }
    });
  }

  // ---------- Acciones de la tabla ----------
  async function cambiarEstado(p) {
    const activo = p.estado === 'Activo';
    const nombre = p.nombres + ' ' + p.apellidos;
    const ok = await confirmar(
      activo ? '¿Inactivar a ' + nombre + '? No podrá iniciar sesión, pero se conserva todo su historial.' : '¿Reactivar a ' + nombre + '? Podrá volver a iniciar sesión.',
      { titulo: activo ? 'Inactivar' : 'Reactivar', textoOk: activo ? 'Inactivar' : 'Reactivar', peligro: activo });
    if (!ok) return;
    try {
      await api(cfg.acciones.estado, { [cfg.idCampo]: p[cfg.idCampo], estado: activo ? 'Inactivo' : 'Activo' });
      toast(activo ? 'Inactivado' : 'Reactivado', 'ok');
      await cargar();
    } catch (err) { toast(err.message, 'error'); }
  }

  async function restablecerClave(p) {
    const nombre = p.nombres + ' ' + p.apellidos;
    const ok = await confirmar('Se generará una contraseña temporal nueva para ' + nombre + ' y se cerrará su sesión actual.', { titulo: 'Restablecer contraseña', textoOk: 'Restablecer' });
    if (!ok) return;
    try {
      const r = await api('resetClave', { id_usuario: p.id_usuario });
      mostrarCredenciales({ titulo: 'Contraseña restablecida', email: r.email, clave: r.claveTemporal });
    } catch (err) { toast(err.message, 'error'); }
  }

  $('zonaLista').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-a]');
    if (!b) return;
    const p = datos.find((x) => x[cfg.idCampo] === b.dataset.id);
    if (!p) return;
    if (b.dataset.a === 'editar') abrirFormulario(p);
    else if (b.dataset.a === 'estado') cambiarEstado(p);
    else if (b.dataset.a === 'clave') restablecerClave(p);
  });
  $('btnNuevo').addEventListener('click', () => abrirFormulario(null));
  $('fBuscar').addEventListener('input', debounce((e) => { filtro.q = e.target.value; dibujar(); }, 150));
  $('fEstado').addEventListener('change', (e) => { filtro.estado = e.target.value; dibujar(); });

  cargar();
}
