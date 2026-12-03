import { iniciarPersonas } from './personas.js';

iniciarPersonas({
  menuId: 'alumnos', singular: 'alumno', plural: 'Alumnos', subtitulo: 'Registro de alumnos de la academia',
  idCampo: 'id_alumno',
  acciones: { listar: 'listarAlumnos', crear: 'crearAlumno', editar: 'editarAlumno', estado: 'estadoAlumno' },
  campos: [
    { n: 'dni', et: 'Documento (DNI)', req: true, max: 15 },
    { n: 'nombres', et: 'Nombres', req: true, max: 150, auto: 'off' },
    { n: 'apellidos', et: 'Apellidos', req: true, max: 150 },
    { n: 'email', et: 'Correo electrónico', req: true, tipo: 'email', max: 120 },
    { n: 'telefono', et: 'Teléfono', tipo: 'tel', max: 20 },
    { n: 'fecha_nacimiento', et: 'Fecha de nacimiento', tipo: 'date' },
    { n: 'direccion', et: 'Dirección', ancho: true, max: 150 },
    { n: 'apoderado', et: 'Apoderado (si es menor de edad)', max: 150 },
    { n: 'telefono_apoderado', et: 'Teléfono del apoderado', tipo: 'tel', max: 20 }
  ]
});
