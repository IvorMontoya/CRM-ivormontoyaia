export type EstadoProyecto = "activo" | "pausado" | "cerrado";

export const ESTADOS_PROYECTO: Record<EstadoProyecto, string> = {
  activo: "Activo",
  pausado: "Pausado",
  cerrado: "Cerrado",
};

export interface Cliente {
  id: string;
  nombre: string;
  empresa: string;
  email: string;
  creadoEn: string;
  /** Resumen libre del cliente y de los acuerdos generales. */
  resumen?: string;
}

/** Enlace o acceso a una herramienta del cliente. Nunca contiene contraseñas. */
export interface Enlace {
  id: string;
  nombre: string;
  url: string;
  creadoEn: string;
}

export interface Entregable {
  id: string;
  texto: string;
  hecho: boolean;
  /** Proyecto al que pertenece, si se indica. */
  proyectoId?: string;
  creadoEn: string;
}

export type TipoNota = "nota" | "solicitud";

export interface Nota {
  id: string;
  tipo: TipoNota;
  texto: string;
  /** Email de quien la escribió. */
  autor: string;
  /** Solo para solicitudes. */
  hecha?: boolean;
  proyectoId?: string;
  creadoEn: string;
}

export type TipoEvento = "reunion" | "entrega" | "vencimiento" | "recordatorio";

export const TIPOS_EVENTO: Record<TipoEvento, string> = {
  reunion: "Reunión",
  entrega: "Entrega",
  vencimiento: "Vencimiento",
  recordatorio: "Recordatorio",
};

/** Evento del calendario de la agencia. La fecha va en formato YYYY-MM-DD y la hora en HH:mm. */
export interface Evento {
  id: string;
  titulo: string;
  fecha: string;
  hora?: string;
  tipo: TipoEvento;
  clienteId?: string;
  proyectoId?: string;
  notas?: string;
  /** Persona de contacto de la reunión o entrega. */
  contactoNombre?: string;
  contactoTelefono?: string;
  contactoEmail?: string;
  /** Nombre de proyecto escrito a mano, cuando no coincide con ningún proyecto existente. */
  proyectoNombre?: string;
  creadoPor: string;
  creadoEn: string;
}

export type CamposEvento = Pick<Evento, "titulo" | "fecha" | "tipo"> &
  Partial<Pick<Evento, "hora" | "clienteId" | "proyectoId" | "notas" | "contactoNombre" | "contactoTelefono" | "contactoEmail" | "proyectoNombre">>;

export interface Ficha {
  enlaces: Enlace[];
  entregables: Entregable[];
  notas: Nota[];
}

export interface Proyecto {
  id: string;
  clienteId: string;
  nombre: string;
  descripcion: string;
  estado: EstadoProyecto;
  creadoEn: string;
  /** Importe en euros. Opcional: los proyectos antiguos no lo tienen. */
  presupuesto?: number | null;
  /** Fechas en formato YYYY-MM-DD. */
  fechaInicio?: string | null;
  fechaFin?: string | null;
}

export interface Comentario {
  id: string;
  proyectoId: string;
  texto: string;
  autor: string;
  creadoEn: string;
}

export type EtapaLead = "nuevo" | "contactado" | "calificado" | "propuesta" | "negociacion" | "ganado" | "perdido";

export const ETAPAS_LEAD: Record<EtapaLead, string> = {
  nuevo: "Nuevo",
  contactado: "Contactado",
  calificado: "Calificado",
  propuesta: "Propuesta",
  negociacion: "Negociación",
  ganado: "Ganado",
  perdido: "Perdido",
};

export interface Lead {
  id: string;
  nombreContacto: string;
  empresa: string;
  email: string;
  telefono: string;
  origen: string;
  valorEstimado: number | null;
  /** Email del miembro responsable. */
  responsable: string;
  etapa: EtapaLead;
  notas: string;
  /** Cliente creado al convertir el lead. */
  clienteId?: string;
  creadoEn: string;
  actualizadoEn?: string;
}

export type CamposLead = Omit<Lead, "id" | "creadoEn" | "actualizadoEn">;

/** Dentro de un espacio: `dueno` gestiona el equipo; `miembro` trabaja con los datos. */
export type RolMiembro = "dueno" | "miembro";

export interface Miembro {
  /** Email del miembro; también es el id del documento. */
  email: string;
  rol: RolMiembro;
  creadoEn: string;
  /** Nombre que se muestra en el equipo. */
  nombre?: string;
}

export type EstadoPago = "activo" | "pendiente" | "impagado" | "suspendido";

/** Espacio de trabajo de un cliente. Solo la plataforma lo da de alta y de baja. */
export interface Espacio {
  id: string;
  nombre: string;
  responsableEmail: string;
  creadoEn: string;
  estadoPago: EstadoPago;
}

/** Invitación pendiente a un espacio. Su id es `{espacioId}__{email}`. */
export interface Invitacion {
  id: string;
  espacioId: string;
  email: string;
  rol: RolMiembro;
  creadoPor: string;
  creadoEn: string;
}

export interface DatosCrm {
  clientes: Cliente[];
  proyectos: Proyecto[];
  comentarios: Comentario[];
  leads: Lead[];
  miembros: Miembro[];
}

/** Datos de la versión anterior guardados en el navegador: solo lo que se puede importar. */
export type DatosLocales = Pick<DatosCrm, "clientes" | "proyectos" | "comentarios">;

export type CamposCliente = Pick<Cliente, "nombre" | "empresa" | "email">;
export type CamposProyecto = Pick<Proyecto, "clienteId" | "nombre" | "descripcion" | "estado"> &
  Partial<Pick<Proyecto, "presupuesto" | "fechaInicio" | "fechaFin">>;

export function datosVacios(): DatosCrm {
  return { clientes: [], proyectos: [], comentarios: [], leads: [], miembros: [] };
}
