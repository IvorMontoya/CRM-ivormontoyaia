"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { FirebaseError } from "firebase/app";
import { useAuth } from "@/components/auth-provider";
import * as repo from "@/lib/crm/repositorio";
import {
  datosVacios,
  type CamposCliente,
  type CamposLead,
  type CamposProyecto,
  type DatosCrm,
  type DatosLocales,
  type Espacio,
  type EstadoProyecto,
  type EtapaLead,
  type Invitacion,
  type Lead,
  type RolMiembro,
} from "@/lib/crm/tipos";

/** Acciones de escritura del espacio actual. Devuelven promesas que se rechazan si Firestore no acepta el cambio. */
export interface AccionesCrm {
  crearCliente: (campos: CamposCliente) => Promise<void>;
  eliminarCliente: (clienteId: string) => Promise<void>;
  crearProyecto: (campos: CamposProyecto) => Promise<void>;
  cambiarEstadoProyecto: (proyectoId: string, estado: EstadoProyecto) => Promise<void>;
  eliminarProyecto: (proyectoId: string) => Promise<void>;
  crearComentario: (proyectoId: string, texto: string, autor: string) => Promise<void>;
  eliminarComentario: (comentarioId: string) => Promise<void>;
  importarLocales: (
    locales: DatosLocales,
    autor: string,
  ) => Promise<{ clientes: number; proyectos: number; comentarios: number }>;
  crearLead: (campos: CamposLead) => Promise<void>;
  actualizarLead: (leadId: string, campos: CamposLead) => Promise<void>;
  cambiarEtapaLead: (leadId: string, etapa: EtapaLead) => Promise<void>;
  eliminarLead: (leadId: string) => Promise<void>;
  convertirLeadEnCliente: (lead: Lead) => Promise<void>;
  /** Invita a alguien como miembro. Los dueños no pueden invitar a otros dueños. */
  invitar: (email: string) => Promise<void>;
  cancelarInvitacion: (email: string) => Promise<void>;
  quitarMiembro: (email: string) => Promise<void>;
  aceptarInvitacion: (invitacion: Invitacion) => Promise<void>;
}

interface CrmContextValue {
  /** Espacio de trabajo de la persona, o `null` si aún no tiene ninguno. */
  espacioId: string | null;
  espacio: Espacio | null;
  datos: DatosCrm;
  /** Invitaciones pendientes del espacio. Solo se rellenan para dueños. */
  invitaciones: Invitacion[];
  /** Invitaciones recibidas por la persona. Se usan cuando aún no tiene espacio. */
  invitacionesRecibidas: Invitacion[];
  cargando: boolean;
  /** La persona no tiene espacio asignado: aún no ha aceptado ninguna invitación. */
  sinEspacio: boolean;
  /** Las reglas deniegan el acceso: no verificado o no es miembro. */
  sinAcceso: boolean;
  /** El espacio está suspendido: no se muestran sus datos. */
  suspendido: boolean;
  /** El pago no está activo: se puede leer, pero no escribir. */
  soloLectura: boolean;
  error: string | null;
  /** Rol de la persona en su espacio, o `null` si no lo tiene. */
  miRol: RolMiembro | null;
  acciones: AccionesCrm;
}

const CrmContext = createContext<CrmContextValue | null>(null);

const esDenegado = (fallo: unknown) => fallo instanceof FirebaseError && fallo.code === "permission-denied";

const mensajeDeFallo = (fallo: unknown) =>
  esDenegado(fallo)
    ? "No tienes acceso a este espacio de trabajo."
    : "No se pueden leer los datos. Revisa la conexión e inténtalo de nuevo.";

/**
 * Carga el espacio de trabajo de la persona y escucha sus datos en tiempo real.
 * Debe montarse solo cuando el usuario ya ha iniciado sesión (ver `panel/layout.tsx`).
 */
export function CrmProvider({ children }: { children: ReactNode }) {
  const { usuario } = useAuth();
  const emailUsuario = usuario?.email?.toLowerCase() ?? null;

  // undefined: aún no se sabe. null: sin espacio. Cadena: id del espacio.
  const [espacioId, setEspacioId] = useState<string | null | undefined>(undefined);
  // undefined: aún no ha llegado. null: el documento del espacio no existe (p. ej., tras una baja).
  const [espacio, setEspacio] = useState<Espacio | null | undefined>(undefined);
  const [datos, setDatos] = useState<DatosCrm>(datosVacios);
  const [datosListos, setDatosListos] = useState(false);
  const [invitaciones, setInvitaciones] = useState<Invitacion[]>([]);
  const [recibidas, setRecibidas] = useState<Invitacion[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [sinAcceso, setSinAcceso] = useState(false);

  // 1. Espacio de la persona. Es en tiempo real: cambia al aceptar una invitación.
  useEffect(() => {
    if (!emailUsuario) return;
    return repo.suscribirEspacioDeUsuario(
      emailUsuario,
      (id) => {
        setEspacioId(id);
        setError(null);
        setSinAcceso(false);
      },
      (fallo) => {
        console.error(fallo);
        setSinAcceso(esDenegado(fallo));
        setError(mensajeDeFallo(fallo));
      },
    );
  }, [emailUsuario]);

  // 2. Espacio, miembros y datos del espacio.
  useEffect(() => {
    if (!espacioId) return;
    const alFallar = (fallo: Error) => {
      console.error(fallo);
      setSinAcceso(esDenegado(fallo));
      setError(mensajeDeFallo(fallo));
    };
    const u1 = repo.suscribirEspacio(espacioId, setEspacio, alFallar);
    const u2 = repo.suscribirDatos(
      espacioId,
      (nuevos) => {
        setDatos(nuevos);
        setDatosListos(true);
        setError(null);
        setSinAcceso(false);
      },
      alFallar,
    );
    return () => {
      u1();
      u2();
    };
  }, [espacioId]);

  const miRol: RolMiembro | null = emailUsuario
    ? (datos.miembros.find((m) => m.email === emailUsuario)?.rol ?? null)
    : null;
  const esDueno = miRol === "dueno";

  // 3. Invitaciones pendientes del espacio: solo para dueños.
  useEffect(() => {
    if (!espacioId || !esDueno) return;
    return repo.suscribirInvitaciones(espacioId, setInvitaciones, (fallo) => console.error(fallo));
  }, [espacioId, esDueno]);

  // 4. Invitaciones recibidas, mientras la persona no tenga espacio.
  const sinEspacioActivo = espacioId === null;
  useEffect(() => {
    if (!emailUsuario || !sinEspacioActivo) return;
    return repo.suscribirMisInvitaciones(emailUsuario, setRecibidas, (fallo) => console.error(fallo));
  }, [emailUsuario, sinEspacioActivo]);

  const sinEspacio = espacioId === null || (!!espacioId && espacio === null);
  const suspendido = espacio?.estadoPago === "suspendido";
  const soloLectura = !!espacio && espacio.estadoPago !== "activo" && !suspendido;
  const cargando =
    !sinAcceso && !sinEspacio && (espacioId === undefined || espacio === undefined || !datosListos);

  const espacioSeguro = (): string => {
    if (!espacioId) throw new Error("La cuenta no tiene un espacio de trabajo");
    return espacioId;
  };
  const emailSeguro = (): string => {
    if (!emailUsuario) throw new Error("Sesión no iniciada");
    return emailUsuario;
  };

  const acciones: AccionesCrm = {
    crearCliente: (campos) => repo.crearCliente(espacioSeguro(), campos),
    eliminarCliente: (clienteId) => repo.eliminarCliente(espacioSeguro(), datos, clienteId),
    crearProyecto: (campos) => repo.crearProyecto(espacioSeguro(), campos),
    cambiarEstadoProyecto: (proyectoId, estado) => repo.actualizarEstadoProyecto(espacioSeguro(), proyectoId, estado),
    eliminarProyecto: (proyectoId) => repo.eliminarProyecto(espacioSeguro(), datos, proyectoId),
    crearComentario: (proyectoId, texto, autor) => repo.crearComentario(espacioSeguro(), proyectoId, texto, autor),
    eliminarComentario: (comentarioId) => repo.eliminarComentario(espacioSeguro(), comentarioId),
    importarLocales: (locales, autor) => repo.importarDatosLocales(espacioSeguro(), locales, autor),
    crearLead: (campos) => repo.crearLead(espacioSeguro(), campos),
    actualizarLead: (leadId, campos) => repo.actualizarLead(espacioSeguro(), leadId, campos),
    cambiarEtapaLead: (leadId, etapa) => repo.cambiarEtapaLead(espacioSeguro(), leadId, etapa),
    eliminarLead: (leadId) => repo.eliminarLead(espacioSeguro(), leadId),
    convertirLeadEnCliente: (lead) => repo.convertirLeadEnCliente(espacioSeguro(), lead),
    invitar: (email) => repo.invitarMiembro(espacioSeguro(), email, "miembro", emailSeguro()),
    cancelarInvitacion: (email) => repo.cancelarInvitacion(espacioSeguro(), email),
    quitarMiembro: (email) => repo.quitarMiembro(espacioSeguro(), email),
    aceptarInvitacion: (invitacion) => repo.aceptarInvitacion(invitacion.espacioId, emailSeguro(), invitacion.rol),
  };

  return (
    <CrmContext.Provider
      value={{
        espacioId: espacioId ?? null,
        espacio: espacio ?? null,
        datos,
        invitaciones: esDueno ? invitaciones : [],
        invitacionesRecibidas: sinEspacio ? recibidas : [],
        cargando,
        sinEspacio,
        sinAcceso,
        suspendido,
        soloLectura,
        error,
        miRol,
        acciones,
      }}
    >
      {children}
    </CrmContext.Provider>
  );
}

export function useCrm(): CrmContextValue {
  const contexto = useContext(CrmContext);
  if (!contexto) throw new Error("useCrm debe usarse dentro de CrmProvider");
  return contexto;
}
