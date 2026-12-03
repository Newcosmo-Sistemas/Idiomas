/**
 * config.js — Ajustes del sistema. Es el ÚNICO archivo que debes editar para conectar el frontend. 
 */
export const CONFIG = {
  // Pega aquí la URL del Web App de Apps Script (la que termina en /exec)
  API_URL: 'https://script.google.com/macros/s/AKfycbxflfvcy99EXtW1i8WjUA8KWaH6m4pXjTiCnLLBwX1k-eD_6MYz3tHMWtC0M_6U-aMp/exec',

  ACADEMIA_NOMBRE: 'Mi Academia de Idiomas',
  MONEDA: 'S/',
  TIMEOUT_MS: 30000,
  SESION_KEY: 'academia.sesion',

  // Página de inicio de cada rol (relativa a la raíz del sitio)
  RUTAS: {
    LOGIN: 'index.html',
    ADMIN: 'admin/dashboard.html',
    PROFESOR: 'profesor/mis-grupos.html',
    ALUMNO: 'alumno/inicio.html'
  },

  // Las páginas dentro de /admin, /profesor o /alumno necesitan subir un nivel
  ROOT: /\/(admin|profesor|alumno)\//.test(location.pathname) ? '../' : ''
};
