import { iniciarPersonas } from './personas.js';

iniciarPersonas({
  menuId: 'profesores', singular: 'profesor', plural: 'Profesores', subtitulo: 'Docentes de la academia',
  idCampo: 'id_profesor',
  acciones: { listar: 'listarProfesores', crear: 'crearProfesor', editar: 'editarProfesor', estado: 'estadoProfesor' },
  campos: [
    { n: 'dni', et: 'Documento (DNI)', req: true, max: 15 },
    { n: 'nombres', et: 'Nombres', req: true, max: 150 },
    { n: 'apellidos', et: 'Apellidos', req: true, max: 150 },
    { n: 'email', et: 'Correo electrónico', req: true, tipo: 'email', max: 120 },
    { n: 'telefono', et: 'Teléfono', tipo: 'tel', max: 20 },
    { n: 'idiomas', et: 'Idiomas que enseña', max: 150 }
  ]
});
