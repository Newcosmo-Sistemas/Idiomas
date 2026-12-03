/**
 * login.js — Lógica de index.html: saludo animado, inicio de sesión y cambio de clave obligatorio.
 */
import { CONFIG } from './config.js';
import * as Auth from './auth.js';
import { ocupado } from './ui.js';
import { claveValida } from './utils.js';

const $ = (id) => document.getElementById(id);

// ---------- Marca y saludo ----------
document.title = CONFIG.ACADEMIA_NOMBRE + ' · Iniciar sesión';
$('nombreAcademia').textContent = CONFIG.ACADEMIA_NOMBRE;

const SALUDOS = [
  ['Hola', 'Español', 'es'], ['Hello', 'English', 'en'], ['Bonjour', 'Français', 'fr'],
  ['Ciao', 'Italiano', 'it'], ['Olá', 'Português', 'pt'], ['Hallo', 'Deutsch', 'de'], ['你好', '中文', 'zh']
];
(function animarSaludo() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return; // queda "Hola" fijo
  const palabra = $('saludo'), idioma = $('saludoIdioma');
  let i = 0;
  setInterval(() => {
    palabra.classList.add('saliendo');
    setTimeout(() => {
      i = (i + 1) % SALUDOS.length;
      palabra.textContent = SALUDOS[i][0];
      palabra.lang = SALUDOS[i][2];
      idioma.textContent = SALUDOS[i][1];
      palabra.classList.remove('saliendo');
      palabra.classList.add('entrando');
      void palabra.offsetWidth; // fuerza el reflujo para que la entrada se anime
      palabra.classList.remove('entrando');
    }, 350);
  }, 2800);
})();

// ---------- Avisos ----------
function mostrarAviso(id, texto, tipo) {
  const el = $(id);
  el.textContent = texto;
  el.className = 'aviso' + (tipo === 'info' ? ' aviso--info' : '');
  el.hidden = false;
}
function ocultarAviso(id) { $(id).hidden = true; }

// ---------- Vistas ----------
let claveTemporalEscrita = null; // solo en memoria, para no pedirla dos veces

function mostrarLogin() { $('vistaClave').hidden = true; $('vistaLogin').hidden = false; $('email').focus(); }

function mostrarCambioClave() {
  $('vistaLogin').hidden = true;
  $('vistaClave').hidden = false;
  $('grupoClaveActual').hidden = claveTemporalEscrita !== null;
  (claveTemporalEscrita !== null ? $('claveNueva') : $('claveActual')).focus();
}

async function continuar(usuario) {
  if (usuario.debe_cambiar_clave) mostrarCambioClave();
  else Auth.irAlInicio(usuario);
}

// ---------- Mostrar / ocultar contraseña ----------
document.querySelectorAll('.ver-clave').forEach((btn) => {
  btn.addEventListener('click', () => {
    const campo = $(btn.dataset.para);
    const visible = campo.type === 'text';
    campo.type = visible ? 'password' : 'text';
    btn.textContent = visible ? 'Mostrar' : 'Ocultar';
    btn.setAttribute('aria-pressed', String(!visible));
  });
});

// ---------- Inicio de sesión ----------
$('formLogin').addEventListener('submit', async (e) => {
  e.preventDefault();
  ocultarAviso('avisoLogin');
  const email = $('email').value.trim();
  const password = $('password').value;
  if (!email || !password) { mostrarAviso('avisoLogin', 'Escribe tu correo y tu contraseña.'); return; }

  const btn = $('btnEntrar');
  ocupado(btn, true, 'Entrando…');
  try {
    const usuario = await Auth.login(email, password);
    claveTemporalEscrita = usuario.debe_cambiar_clave ? password : null;
    $('password').value = '';
    await continuar(usuario);
  } catch (err) {
    mostrarAviso('avisoLogin', err.message);
    $('password').select();
  } finally {
    ocupado(btn, false);
  }
});

// ---------- Cambio de contraseña obligatorio ----------
$('formClave').addEventListener('submit', async (e) => {
  e.preventDefault();
  ocultarAviso('avisoClave');
  const actual = claveTemporalEscrita !== null ? claveTemporalEscrita : $('claveActual').value;
  const nueva = $('claveNueva').value;
  const repetir = $('claveRepetir').value;

  if (!actual) { mostrarAviso('avisoClave', 'Escribe tu contraseña temporal.'); return; }
  if (!claveValida(nueva)) { mostrarAviso('avisoClave', 'La nueva contraseña debe tener al menos 8 caracteres, con letras y números.'); return; }
  if (nueva !== repetir) { mostrarAviso('avisoClave', 'Las contraseñas nuevas no coinciden.'); return; }
  if (nueva === actual) { mostrarAviso('avisoClave', 'La nueva contraseña debe ser distinta de la temporal.'); return; }

  const btn = $('btnGuardarClave');
  ocupado(btn, true, 'Guardando…');
  try {
    await Auth.cambiarClave(actual, nueva);
    claveTemporalEscrita = null;
    Auth.irAlInicio(Auth.usuarioActual());
  } catch (err) {
    mostrarAviso('avisoClave', err.message);
  } finally {
    ocupado(btn, false);
  }
});

$('btnOtraCuenta').addEventListener('click', async () => {
  await Auth.logout(); // cierra la sesión en el servidor y vuelve a este formulario
});

// ---------- Arranque ----------
(async function iniciar() {
  if (new URLSearchParams(location.search).get('expirada')) {
    mostrarAviso('avisoLogin', 'Tu sesión expiró. Inicia sesión de nuevo.', 'info');
  }
  if (Auth.haySesion()) {
    try {
      const usuario = await Auth.validarSesion();
      await continuar(usuario);
      return;
    } catch (e) { Auth.limpiarSesion(); }
  }
  mostrarLogin();
})();
