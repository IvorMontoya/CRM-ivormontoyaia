import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type CollectionReference,
  type DocumentReference,
  type Unsubscribe,
  type WriteBatch,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import type {
  CamposCliente,
  CamposLead,
  CamposProyecto,
  Cliente,
  Comentario,
  DatosCrm,
  DatosLocales,
  CamposEvento,
  Enlace,
  Entregable,
  Espacio,
  EstadoPago,
  Evento,
  EstadoProyecto,
  Ficha,
  Invitacion,
  Nota,
  TipoNota,
  EtapaLead,
  Lead,
  Miembro,
  Proyecto,
  RolMiembro,
} from "./tipos";

// ---------------------------------------------------------------------------
// Acceso a Firestore. Cada espacio tiene sus datos en `espacios/{espacioId}/...`.
// Las reglas (`firestore.rules`) solo dejan leer y escribir a los miembros del espacio.
// Todas las funciones de datos reciben el espacio como primer argumento.
// ---------------------------------------------------------------------------

type Coleccion = "clientes" | "proyectos" | "comentarios" | "leads";
type Operacion = (lote: WriteBatch) => void;

// Firestore admite hasta 500 operaciones por lote. Usamos un margen.
const TAM_LOTE = 400;

// Límites que coinciden con las reglas. Se aplican al escribir para no recibir rechazos.
const LIMITES = { nombre: 120, empresa: 120, email: 254, clienteId: 128, descripcion: 2000, texto: 5000, telefono: 40, origen: 60, notas: 2000 };

const ESTADOS_PROYECTO: EstadoProyecto[] = ["activo", "pausado", "cerrado"];
const ETAPAS: EtapaLead[] = ["nuevo", "contactado", "calificado", "propuesta", "negociacion", "ganado", "perdido"];

function raiz() {
  if (!db) throw new Error("Firestore no está configurado");
  return db;
}

/** Ruta dentro de un espacio: `espacios/{espacioId}/...`. Es el único sitio que construye rutas de datos. */
function rutaEspacio(espacioId: string, ...partes: string[]): string {
  return ["espacios", espacioId, ...partes].join("/");
}

function coleccion(espacioId: string, nombre: Coleccion): CollectionReference {
  return collection(raiz(), rutaEspacio(espacioId, nombre));
}

function referencia(espacioId: string, nombre: Coleccion, id: string): DocumentReference {
  return doc(raiz(), rutaEspacio(espacioId, nombre, id));
}

const recortar = (valor: unknown, maximo: number) =>
  typeof valor === "string" ? valor.trim().slice(0, maximo) : "";

const estadoValido = (valor: unknown): EstadoProyecto =>
  ESTADOS_PROYECTO.includes(valor as EstadoProyecto) ? (valor as EstadoProyecto) : "activo";

const etapaValida = (valor: unknown): EtapaLead =>
  ETAPAS.includes(valor as EtapaLead) ? (valor as EtapaLead) : "nuevo";

const ahora = () => new Date().toISOString();

// Mismos límites que las reglas: presupuesto entre 0 y 1.000.000.000 y fechas YYYY-MM-DD.
const presupuestoValido = (valor: unknown): number | null =>
  typeof valor === "number" && Number.isFinite(valor) && valor >= 0 && valor <= 1_000_000_000
    ? Math.round(valor * 100) / 100
    : null;

const fechaValida = (valor: unknown): string | null =>
  typeof valor === "string" && /^\d{4}-\d{2}-\d{2}$/.test(valor) ? valor : null;

const valorLeadValido = (valor: unknown): number | null =>
  typeof valor === "number" && Number.isFinite(valor) && valor >= 0 && valor <= 1_000_000_000
    ? Math.round(valor * 100) / 100
    : null;

async function escribirPorLotes(operaciones: Operacion[]) {
  for (let i = 0; i < operaciones.length; i += TAM_LOTE) {
    const lote = writeBatch(raiz());
    operaciones.slice(i, i + TAM_LOTE).forEach((op) => op(lote));
    await lote.commit();
  }
}

// ---------------------------------------------------------------------------
// Espacios, invitaciones y plataforma
// ---------------------------------------------------------------------------

const idInvitacion = (espacioId: string, email: string) => `${espacioId}__${email}`;

/** Escucha el espacio al que pertenece la persona. Entrega `null` si no tiene ninguno. */
export function suscribirEspacioDeUsuario(email: string, alCambiar: (espacioId: string | null) => void, alFallar: (error: Error) => void): Unsubscribe {
  if (!db) return () => {};
  return onSnapshot(
    doc(raiz(), "espacioDeUsuario", email),
    (snap) => alCambiar(snap.exists() ? String(snap.data().espacioId) : null),
    alFallar,
  );
}

/** Escucha el documento de un espacio. Entrega `null` si no existe (por ejemplo, tras una baja). */
export function suscribirEspacio(espacioId: string, alCambiar: (espacio: Espacio | null) => void, alFallar: (error: Error) => void): Unsubscribe {
  if (!db) return () => {};
  return onSnapshot(
    doc(raiz(), "espacios", espacioId),
    (snap) => {
      if (!snap.exists()) return alCambiar(null);
      alCambiar({ id: snap.id, ...(snap.data() as Omit<Espacio, "id">) });
    },
    alFallar,
  );
}

/** Invitaciones que ha recibido la persona. Para mostrar a quién aceptar cuando aún no tiene espacio. */
export function suscribirMisInvitaciones(email: string, alCambiar: (invitaciones: Invitacion[]) => void, alFallar: (error: Error) => void): Unsubscribe {
  if (!db) return () => {};
  return onSnapshot(
    query(collection(raiz(), "invitaciones"), where("email", "==", email)),
    (snap) => alCambiar(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Invitacion, "id">) }))),
    alFallar,
  );
}

/** Invitaciones pendientes de un espacio. Solo las ven los dueños. */
export function suscribirInvitaciones(espacioId: string, alCambiar: (invitaciones: Invitacion[]) => void, alFallar: (error: Error) => void): Unsubscribe {
  if (!db) return () => {};
  return onSnapshot(
    query(collection(raiz(), "invitaciones"), where("espacioId", "==", espacioId)),
    (snap) => alCambiar(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Invitacion, "id">) }))),
    alFallar,
  );
}

/** Acepta una invitación: alta como miembro, espacio asignado e invitación borrada, en un solo lote. */
export async function aceptarInvitacion(espacioId: string, email: string, rol: RolMiembro): Promise<void> {
  const lote = writeBatch(raiz());
  lote.set(doc(raiz(), rutaEspacio(espacioId, "miembros", email)), { rol, creadoEn: ahora() });
  lote.set(doc(raiz(), "espacioDeUsuario", email), { espacioId, creadoEn: ahora() });
  lote.delete(doc(raiz(), "invitaciones", idInvitacion(espacioId, email)));
  await lote.commit();
}

/** Invita a una persona a un espacio. Lo puede hacer un dueño (solo como miembro) o la plataforma. */
export async function invitarMiembro(espacioId: string, email: string, rol: RolMiembro, creadoPor: string): Promise<void> {
  const correo = email.trim().toLowerCase();
  await setDoc(doc(raiz(), "invitaciones", idInvitacion(espacioId, correo)), {
    espacioId,
    email: correo,
    rol,
    creadoPor: recortar(creadoPor, LIMITES.email),
    creadoEn: ahora(),
  });
}

export async function cancelarInvitacion(espacioId: string, email: string): Promise<void> {
  await deleteDoc(doc(raiz(), "invitaciones", idInvitacion(espacioId, email.trim().toLowerCase())));
}

/** Quita a alguien del equipo. El dueño puede quitar a cualquiera; cualquiera puede salirse. */
export async function quitarMiembro(espacioId: string, email: string): Promise<void> {
  await deleteDoc(doc(raiz(), rutaEspacio(espacioId, "miembros", email.trim().toLowerCase())));
}

/** Da de alta un espacio y deja invitado a su responsable como dueño. Solo la plataforma. */
export async function crearEspacio(nombre: string, responsableEmail: string, creadoPor: string): Promise<string> {
  const correo = responsableEmail.trim().toLowerCase();
  const ref = doc(collection(raiz(), "espacios"));
  // Primero el espacio: las reglas comprueban que exista antes de invitar.
  await setDoc(ref, {
    nombre: recortar(nombre, LIMITES.nombre),
    responsableEmail: correo,
    creadoEn: ahora(),
    estadoPago: "pendiente",
  });
  await invitarMiembro(ref.id, correo, "dueno", creadoPor);
  return ref.id;
}

export async function cambiarEstadoPago(espacioId: string, estado: EstadoPago): Promise<void> {
  await updateDoc(doc(raiz(), "espacios", espacioId), { estadoPago: estado });
}

/** Lista de todos los espacios. Solo la plataforma la puede leer. */
export function suscribirEspacios(alCambiar: (espacios: Espacio[]) => void, alFallar: (error: Error) => void): Unsubscribe {
  if (!db) return () => {};
  return onSnapshot(
    collection(raiz(), "espacios"),
    (snap) => alCambiar(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Espacio, "id">) }))),
    alFallar,
  );
}

/** Indica si la persona está en el registro de la plataforma. */
export async function esPlataforma(email: string): Promise<boolean> {
  const snap = await getDoc(doc(raiz(), "plataforma", email));
  return snap.exists();
}

// ---------------------------------------------------------------------------
// Lectura en tiempo real de los datos del espacio
// ---------------------------------------------------------------------------

const porCreacion = <T extends { creadoEn: string }>(items: T[]) =>
  items.sort((a, b) => String(a.creadoEn ?? "").localeCompare(String(b.creadoEn ?? "")));

/**
 * Escucha las colecciones del espacio y sus miembros.
 * Si las reglas deniegan el acceso (no eres miembro o no has verificado el email), `alFallar` avisa.
 */
export function suscribirDatos(
  espacioId: string,
  alCambiar: (datos: DatosCrm) => void,
  alFallar: (error: Error) => void,
): Unsubscribe {
  if (!db) {
    alFallar(new Error("Firestore no está configurado"));
    return () => {};
  }

  const listo = { clientes: false, proyectos: false, comentarios: false, leads: false, miembros: false };
  let clientes: Cliente[] = [];
  let proyectos: Proyecto[] = [];
  let comentarios: Comentario[] = [];
  let leads: Lead[] = [];
  let miembros: Miembro[] = [];

  // Solo avisamos cuando todas las colecciones han llegado al menos una vez.
  const emitir = () => {
    if (Object.values(listo).every(Boolean)) {
      alCambiar({ clientes, proyectos, comentarios, leads, miembros });
    }
  };

  const u1 = onSnapshot(
    coleccion(espacioId, "clientes"),
    (snap) => {
      clientes = porCreacion(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Cliente, "id">) })));
      listo.clientes = true;
      emitir();
    },
    alFallar,
  );
  const u2 = onSnapshot(
    coleccion(espacioId, "proyectos"),
    (snap) => {
      proyectos = porCreacion(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Proyecto, "id">) })));
      listo.proyectos = true;
      emitir();
    },
    alFallar,
  );
  const u3 = onSnapshot(
    coleccion(espacioId, "comentarios"),
    (snap) => {
      comentarios = porCreacion(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Comentario, "id">) })));
      listo.comentarios = true;
      emitir();
    },
    alFallar,
  );
  const u4 = onSnapshot(
    coleccion(espacioId, "leads"),
    (snap) => {
      leads = porCreacion(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Lead, "id">) })));
      listo.leads = true;
      emitir();
    },
    alFallar,
  );
  const u5 = onSnapshot(
    collection(raiz(), rutaEspacio(espacioId, "miembros")),
    (snap) => {
      miembros = snap.docs
        .map((d) => ({ email: d.id, ...(d.data() as Omit<Miembro, "email">) }))
        .sort((a, b) => a.email.localeCompare(b.email));
      listo.miembros = true;
      emitir();
    },
    alFallar,
  );

  return () => {
    u1();
    u2();
    u3();
    u4();
    u5();
  };
}

// ---------------------------------------------------------------------------
// Clientes, proyectos y comentarios
// ---------------------------------------------------------------------------

export async function crearCliente(espacioId: string, campos: CamposCliente): Promise<void> {
  await addDoc(coleccion(espacioId, "clientes"), {
    nombre: recortar(campos.nombre, LIMITES.nombre),
    empresa: recortar(campos.empresa, LIMITES.empresa),
    email: recortar(campos.email, LIMITES.email),
    creadoEn: ahora(),
  });
}

/** Borra el cliente con sus proyectos y comentarios. Los hijos se borran antes que el padre. */
export async function eliminarCliente(espacioId: string, datos: DatosCrm, clienteId: string): Promise<void> {
  const proyectos = datos.proyectos.filter((p) => p.clienteId === clienteId);
  const idsProyectos = new Set(proyectos.map((p) => p.id));
  const comentarios = datos.comentarios.filter((c) => idsProyectos.has(c.proyectoId));

  // La ficha del cliente (enlaces, entregables y notas) también se borra con él.
  const subcolecciones = await Promise.all(
    (["enlaces", "entregables", "notas"] as const).map((nombre) => getDocs(subcoleccion(espacioId, clienteId, nombre))),
  );
  const fichaRefs = subcolecciones.flatMap((snap) => snap.docs.map((d) => d.ref));

  await escribirPorLotes([
    ...fichaRefs.map((ref) => (lote: WriteBatch) => lote.delete(ref)),
    ...comentarios.map((c) => (lote: WriteBatch) => lote.delete(referencia(espacioId, "comentarios", c.id))),
    ...proyectos.map((p) => (lote: WriteBatch) => lote.delete(referencia(espacioId, "proyectos", p.id))),
    (lote: WriteBatch) => lote.delete(referencia(espacioId, "clientes", clienteId)),
  ]);
}

export async function crearProyecto(espacioId: string, campos: CamposProyecto): Promise<void> {
  await addDoc(coleccion(espacioId, "proyectos"), {
    clienteId: recortar(campos.clienteId, LIMITES.clienteId),
    nombre: recortar(campos.nombre, LIMITES.nombre),
    descripcion: recortar(campos.descripcion, LIMITES.descripcion),
    estado: estadoValido(campos.estado),
    presupuesto: presupuestoValido(campos.presupuesto),
    fechaInicio: fechaValida(campos.fechaInicio),
    fechaFin: fechaValida(campos.fechaFin),
    creadoEn: ahora(),
  });
}

export async function actualizarEstadoProyecto(espacioId: string, proyectoId: string, estado: EstadoProyecto): Promise<void> {
  await updateDoc(referencia(espacioId, "proyectos", proyectoId), { estado: estadoValido(estado) });
}

export async function eliminarProyecto(espacioId: string, datos: DatosCrm, proyectoId: string): Promise<void> {
  const comentarios = datos.comentarios.filter((c) => c.proyectoId === proyectoId);
  await escribirPorLotes([
    ...comentarios.map((c) => (lote: WriteBatch) => lote.delete(referencia(espacioId, "comentarios", c.id))),
    (lote: WriteBatch) => lote.delete(referencia(espacioId, "proyectos", proyectoId)),
  ]);
}

export async function crearComentario(espacioId: string, proyectoId: string, texto: string, autor: string): Promise<void> {
  await addDoc(coleccion(espacioId, "comentarios"), {
    proyectoId: recortar(proyectoId, LIMITES.clienteId),
    texto: recortar(texto, LIMITES.texto),
    // Las reglas exigen que el autor sea el email del usuario autenticado.
    autor: recortar(autor, LIMITES.email),
    creadoEn: ahora(),
  });
}

export async function eliminarComentario(espacioId: string, comentarioId: string): Promise<void> {
  await deleteDoc(referencia(espacioId, "comentarios", comentarioId));
}

// ---------------------------------------------------------------------------
// Ficha de entrega de cada cliente: resumen, enlaces, entregables y notas
// ---------------------------------------------------------------------------

function subcoleccion(espacioId: string, clienteId: string, nombre: "enlaces" | "entregables" | "notas"): CollectionReference {
  return collection(raiz(), rutaEspacio(espacioId, "clientes", clienteId, nombre));
}

function referenciaSub(
  espacioId: string,
  clienteId: string,
  nombre: "enlaces" | "entregables" | "notas",
  id: string,
): DocumentReference {
  return doc(raiz(), rutaEspacio(espacioId, "clientes", clienteId, nombre, id));
}

/** Escucha enlaces, entregables y notas de un cliente. Se llama solo al abrir su ficha. */
export function suscribirFicha(espacioId: string, clienteId: string, alCambiar: (ficha: Ficha) => void): Unsubscribe {
  if (!db) return () => {};

  const estado: Ficha = { enlaces: [], entregables: [], notas: [] };
  const alFallar = (error: Error) => console.error(error);

  const u1 = onSnapshot(
    subcoleccion(espacioId, clienteId, "enlaces"),
    (snap) => {
      estado.enlaces = porCreacion(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Enlace, "id">) })));
      alCambiar({ ...estado });
    },
    alFallar,
  );
  const u2 = onSnapshot(
    subcoleccion(espacioId, clienteId, "entregables"),
    (snap) => {
      estado.entregables = porCreacion(
        snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Entregable, "id">) })),
      );
      alCambiar({ ...estado });
    },
    alFallar,
  );
  const u3 = onSnapshot(
    subcoleccion(espacioId, clienteId, "notas"),
    (snap) => {
      estado.notas = porCreacion(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Nota, "id">) })));
      alCambiar({ ...estado });
    },
    alFallar,
  );

  return () => {
    u1();
    u2();
    u3();
  };
}

export async function actualizarResumen(espacioId: string, clienteId: string, resumen: string): Promise<void> {
  await updateDoc(referencia(espacioId, "clientes", clienteId), { resumen: recortar(resumen, 3000) });
}

export async function crearEnlace(espacioId: string, clienteId: string, nombre: string, url: string): Promise<void> {
  await addDoc(subcoleccion(espacioId, clienteId, "enlaces"), {
    nombre: recortar(nombre, 80),
    url: recortar(url, 500),
    creadoEn: ahora(),
  });
}

export async function eliminarEnlace(espacioId: string, clienteId: string, enlaceId: string): Promise<void> {
  await deleteDoc(referenciaSub(espacioId, clienteId, "enlaces", enlaceId));
}

export async function crearEntregable(espacioId: string, clienteId: string, texto: string, proyectoId?: string): Promise<void> {
  await addDoc(subcoleccion(espacioId, clienteId, "entregables"), {
    texto: recortar(texto, 200),
    hecho: false,
    ...(proyectoId ? { proyectoId: recortar(proyectoId, LIMITES.clienteId) } : {}),
    creadoEn: ahora(),
  });
}

export async function cambiarEntregable(espacioId: string, clienteId: string, entregableId: string, hecho: boolean): Promise<void> {
  await updateDoc(referenciaSub(espacioId, clienteId, "entregables", entregableId), { hecho });
}

export async function eliminarEntregable(espacioId: string, clienteId: string, entregableId: string): Promise<void> {
  await deleteDoc(referenciaSub(espacioId, clienteId, "entregables", entregableId));
}

export async function crearNota(
  espacioId: string,
  clienteId: string,
  campos: { tipo: TipoNota; texto: string; proyectoId?: string },
  autor: string,
): Promise<void> {
  await addDoc(subcoleccion(espacioId, clienteId, "notas"), {
    tipo: campos.tipo,
    texto: recortar(campos.texto, LIMITES.texto),
    // Las reglas exigen que el autor sea el email del usuario autenticado.
    autor: recortar(autor, LIMITES.email),
    ...(campos.tipo === "solicitud" ? { hecha: false } : {}),
    ...(campos.proyectoId ? { proyectoId: recortar(campos.proyectoId, LIMITES.clienteId) } : {}),
    creadoEn: ahora(),
  });
}

export async function cambiarNotaHecha(espacioId: string, clienteId: string, notaId: string, hecha: boolean): Promise<void> {
  await updateDoc(referenciaSub(espacioId, clienteId, "notas", notaId), { hecha });
}

export async function eliminarNota(espacioId: string, clienteId: string, notaId: string): Promise<void> {
  await deleteDoc(referenciaSub(espacioId, clienteId, "notas", notaId));
}

// ---------------------------------------------------------------------------
// Calendario del espacio
// ---------------------------------------------------------------------------

export function suscribirEventos(espacioId: string, alCambiar: (eventos: Evento[]) => void): Unsubscribe {
  if (!db) return () => {};
  return onSnapshot(
    collection(raiz(), rutaEspacio(espacioId, "eventos")),
    (snap) => alCambiar(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Evento, "id">) }))),
    (error) => console.error(error),
  );
}

export async function crearEvento(espacioId: string, campos: CamposEvento, autor: string): Promise<void> {
  await addDoc(collection(raiz(), rutaEspacio(espacioId, "eventos")), {
    titulo: recortar(campos.titulo, 120),
    fecha: campos.fecha,
    tipo: campos.tipo,
    creadoPor: recortar(autor, LIMITES.email),
    creadoEn: ahora(),
    ...(campos.hora ? { hora: campos.hora } : {}),
    ...(campos.clienteId ? { clienteId: campos.clienteId } : {}),
    ...(campos.proyectoId ? { proyectoId: campos.proyectoId } : {}),
    ...(campos.notas ? { notas: recortar(campos.notas, 2000) } : {}),
    ...(campos.proyectoNombre ? { proyectoNombre: recortar(campos.proyectoNombre, 120) } : {}),
    ...(campos.contactoNombre ? { contactoNombre: recortar(campos.contactoNombre, 120) } : {}),
    ...(campos.contactoTelefono ? { contactoTelefono: recortar(campos.contactoTelefono, 40) } : {}),
    ...(campos.contactoEmail ? { contactoEmail: recortar(campos.contactoEmail, 254) } : {}),
  });
}

export async function eliminarEvento(espacioId: string, eventoId: string): Promise<void> {
  await deleteDoc(doc(raiz(), rutaEspacio(espacioId, "eventos", eventoId)));
}

// ---------------------------------------------------------------------------
// Leads
// ---------------------------------------------------------------------------

export async function crearLead(espacioId: string, campos: CamposLead): Promise<void> {
  await addDoc(coleccion(espacioId, "leads"), limpiarLead(campos, ahora()));
}

export async function actualizarLead(espacioId: string, leadId: string, campos: CamposLead): Promise<void> {
  await updateDoc(referencia(espacioId, "leads", leadId), { ...limpiarLead(campos, undefined), actualizadoEn: ahora() });
}

export async function cambiarEtapaLead(espacioId: string, leadId: string, etapa: EtapaLead): Promise<void> {
  await updateDoc(referencia(espacioId, "leads", leadId), { etapa: etapaValida(etapa), actualizadoEn: ahora() });
}

export async function eliminarLead(espacioId: string, leadId: string): Promise<void> {
  await deleteDoc(referencia(espacioId, "leads", leadId));
}

/** Crea un cliente a partir del lead y marca el lead como ganado, enlazado al cliente. */
export async function convertirLeadEnCliente(espacioId: string, lead: Lead): Promise<void> {
  const clienteRef = doc(coleccion(espacioId, "clientes"));
  const lote = writeBatch(raiz());
  lote.set(clienteRef, {
    nombre: recortar(lead.empresa || lead.nombreContacto, LIMITES.nombre) || "Sin nombre",
    empresa: recortar(lead.empresa, LIMITES.empresa),
    email: recortar(lead.email, LIMITES.email),
    creadoEn: ahora(),
  });
  lote.update(referencia(espacioId, "leads", lead.id), {
    etapa: "ganado",
    clienteId: clienteRef.id,
    actualizadoEn: ahora(),
  });
  await lote.commit();
}

function limpiarLead(campos: CamposLead, creadoEn: string | undefined) {
  const datos: Record<string, unknown> = {
    nombreContacto: recortar(campos.nombreContacto, LIMITES.nombre),
    empresa: recortar(campos.empresa, LIMITES.empresa),
    email: recortar(campos.email, LIMITES.email),
    telefono: recortar(campos.telefono, LIMITES.telefono),
    origen: recortar(campos.origen, LIMITES.origen),
    valorEstimado: valorLeadValido(campos.valorEstimado),
    responsable: recortar(campos.responsable, LIMITES.email),
    etapa: etapaValida(campos.etapa),
    notas: recortar(campos.notas, LIMITES.notas),
  };
  if (campos.clienteId) datos.clienteId = recortar(campos.clienteId, LIMITES.clienteId);
  if (creadoEn) datos.creadoEn = creadoEn;
  return datos;
}

// ---------------------------------------------------------------------------
// Importación desde el navegador y migración desde la versión anterior
// ---------------------------------------------------------------------------

/** Copia los datos guardados en el navegador (versión anterior). Genera ids nuevos y reenlaza. */
export async function importarDatosLocales(
  espacioId: string,
  locales: DatosLocales,
  autorDeComentarios: string,
): Promise<{ clientes: number; proyectos: number; comentarios: number }> {
  const operaciones: Operacion[] = [];
  const idClientes = new Map<string, string>();
  const idProyectos = new Map<string, string>();

  for (const c of locales.clientes) {
    const ref = doc(coleccion(espacioId, "clientes"));
    idClientes.set(c.id, ref.id);
    operaciones.push((lote) =>
      lote.set(ref, {
        nombre: recortar(c.nombre, LIMITES.nombre) || "Sin nombre",
        empresa: recortar(c.empresa, LIMITES.empresa),
        email: recortar(c.email, LIMITES.email),
        creadoEn: c.creadoEn || ahora(),
      }),
    );
  }

  let proyectos = 0;
  for (const p of locales.proyectos) {
    const clienteNuevo = idClientes.get(p.clienteId);
    if (!clienteNuevo) continue;
    const ref = doc(coleccion(espacioId, "proyectos"));
    idProyectos.set(p.id, ref.id);
    proyectos++;
    operaciones.push((lote) =>
      lote.set(ref, {
        clienteId: clienteNuevo,
        nombre: recortar(p.nombre, LIMITES.nombre) || "Sin nombre",
        descripcion: recortar(p.descripcion, LIMITES.descripcion),
        estado: estadoValido(p.estado),
        creadoEn: p.creadoEn || ahora(),
      }),
    );
  }

  let comentarios = 0;
  for (const c of locales.comentarios) {
    const proyectoNuevo = idProyectos.get(c.proyectoId);
    const texto = recortar(c.texto, LIMITES.texto);
    if (!proyectoNuevo || !texto) continue;
    comentarios++;
    operaciones.push((lote) =>
      lote.set(doc(coleccion(espacioId, "comentarios")), {
        proyectoId: proyectoNuevo,
        texto,
        autor: autorDeComentarios,
        creadoEn: c.creadoEn || ahora(),
      }),
    );
  }

  await escribirPorLotes(operaciones);
  return { clientes: idClientes.size, proyectos, comentarios };
}

/**
 * Copia los datos de la versión anterior (`usuarios/{uid}`) al espacio indicado.
 * Mantiene los mismos ids, así que repetirla no duplica nada.
 */
export async function migrarDesdeUsuario(espacioId: string, uid: string): Promise<{ clientes: number; proyectos: number; comentarios: number }> {
  const leer = (nombre: "clientes" | "proyectos" | "comentarios") =>
    getDocs(collection(raiz(), "usuarios", uid, nombre)).then((snap) => snap.docs);

  const [clientes, proyectos, comentarios] = await Promise.all([
    leer("clientes"),
    leer("proyectos"),
    leer("comentarios"),
  ]);

  const operaciones: Operacion[] = [
    ...clientes.map((d) => (lote: WriteBatch) => lote.set(referencia(espacioId, "clientes", d.id), d.data())),
    ...proyectos.map((d) => (lote: WriteBatch) => lote.set(referencia(espacioId, "proyectos", d.id), d.data())),
    ...comentarios.map((d) => (lote: WriteBatch) => lote.set(referencia(espacioId, "comentarios", d.id), d.data())),
  ];

  await escribirPorLotes(operaciones);
  return { clientes: clientes.length, proyectos: proyectos.length, comentarios: comentarios.length };
}
