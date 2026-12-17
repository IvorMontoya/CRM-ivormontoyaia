// Pruebas de aislamiento de las reglas multiespacio.
// Se ejecutan contra el emulador de Firestore: npm run test:reglas
// Todos los correos son ficticios (dominio .test).

import { before, after, beforeEach, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, query, setDoc, updateDoc, where, writeBatch } from 'firebase/firestore';

const carpeta = path.dirname(fileURLToPath(import.meta.url));
// Las pruebas leen las reglas de producción (firestore.rules).
const reglas = readFileSync(path.join(carpeta, '..', '..', 'firestore.rules'), 'utf8');

const PLATAFORMA = 'plataforma@ejemplo.test';
const DUENO_A = 'dueno-a@ejemplo.test';
const MIEMBRO_A = 'miembro-a@ejemplo.test';
const DUENO_B = 'dueno-b@ejemplo.test';
const MIEMBRO_C = 'miembro-c@ejemplo.test';
const MIEMBRO_D = 'miembro-d@ejemplo.test';
const NUEVO = 'nuevo@ejemplo.test';
// Restos del modelo anterior (agencia única). Las reglas ya no los permiten.
const LEGACY_ADMIN = 'legacy-admin@ejemplo.test';
const EXTERNO = 'externo@ejemplo.test';

const AHORA = '2026-12-17T10:00:00.000Z';

let testEnv;

before(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: 'crm-pruebas-reglas',
    firestore: { rules: reglas },
  });
});

after(async () => {
  await testEnv.cleanup();
});

beforeEach(async () => {
  await testEnv.clearFirestore();
  await sembrar();
});

// Datos de partida. Espacios:
//   A: activo    (dueno-a: dueño, miembro-a: miembro)
//   B: activo    (dueno-b: dueño)
//   C: impagado  (miembro-c: miembro)
//   D: suspendido (miembro-d: miembro)
async function sembrar() {
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'plataforma', PLATAFORMA), { rol: 'admin', creadoEn: AHORA });

    const espacios = [
      ['A', 'Espacio A', 'activo', DUENO_A, [[DUENO_A, 'dueno'], [MIEMBRO_A, 'miembro']]],
      ['B', 'Espacio B', 'activo', DUENO_B, [[DUENO_B, 'dueno']]],
      ['C', 'Espacio C', 'impagado', MIEMBRO_C, [[MIEMBRO_C, 'miembro']]],
      ['D', 'Espacio D', 'suspendido', MIEMBRO_D, [[MIEMBRO_D, 'miembro']]],
    ];

    for (const [id, nombre, estadoPago, responsable, miembros] of espacios) {
      await setDoc(doc(db, 'espacios', id), {
        nombre,
        responsableEmail: responsable,
        creadoEn: AHORA,
        estadoPago,
      });
      for (const [email, rol] of miembros) {
        await setDoc(doc(db, 'espacios', id, 'miembros', email), { rol, creadoEn: AHORA });
      }
      await setDoc(doc(db, 'espacios', id, 'clientes', 'c1'), clienteNuevo(`Cliente ${id}`));
    }

    // Restos del modelo anterior: deben quedar inaccesibles para cualquiera.
    await setDoc(doc(db, 'miembros', LEGACY_ADMIN), { rol: 'admin', creadoEn: AHORA });
    await setDoc(doc(db, 'agencia', 'principal', 'clientes', 'legacy1'), clienteNuevo('Cliente legado'));

    await setDoc(doc(db, 'espacios', 'A', 'eventos', 'e1'), {
      titulo: 'Reunión del equipo A',
      fecha: '2026-12-20',
      tipo: 'reunion',
      creadoPor: DUENO_A,
      creadoEn: AHORA,
    });
  });
}

async function sembrarInvitacion(espacioId, email, rol) {
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), 'invitaciones', `${espacioId}__${email}`), {
      espacioId,
      email,
      rol,
      creadoPor: PLATAFORMA,
      creadoEn: AHORA,
    });
  });
}

const como = (email, verificado = true) =>
  testEnv.authenticatedContext(email, { email, email_verified: verificado }).firestore();

const sinSesion = () => testEnv.unauthenticatedContext().firestore();

const clienteNuevo = (nombre = 'Cliente nuevo') => ({
  nombre,
  empresa: 'Empresa ficticia',
  email: 'cliente@ejemplo.test',
  creadoEn: AHORA,
});

const espacioNuevo = (nombre, estadoPago = 'pendiente') => ({
  nombre,
  responsableEmail: 'responsable@ejemplo.test',
  creadoEn: AHORA,
  estadoPago,
});

describe('aislamiento entre espacios', () => {
  it('un miembro lee los clientes de su espacio', async () => {
    await assertSucceeds(getDoc(doc(como(MIEMBRO_A), 'espacios/A/clientes/c1')));
  });

  it('un miembro no lee los clientes de otro espacio', async () => {
    await assertFails(getDoc(doc(como(MIEMBRO_A), 'espacios/B/clientes/c1')));
  });

  it('un miembro no escribe en otro espacio', async () => {
    await assertFails(setDoc(doc(como(MIEMBRO_A), 'espacios/B/clientes/nuevo'), clienteNuevo()));
  });

  it('un dueño tampoco entra en otro espacio', async () => {
    await assertFails(getDoc(doc(como(DUENO_A), 'espacios/B/clientes/c1')));
    await assertFails(deleteDoc(doc(como(DUENO_A), 'espacios/B/miembros/' + DUENO_B)));
  });

  it('un miembro no lee la lista de miembros de otro espacio', async () => {
    await assertFails(getDocs(collection(como(MIEMBRO_A), 'espacios/B/miembros')));
  });

  it('sin email verificado no entra ni en su propio espacio', async () => {
    await assertFails(getDoc(doc(como(MIEMBRO_A, false), 'espacios/A/clientes/c1')));
  });

  it('sin sesión no lee nada', async () => {
    await assertFails(getDoc(doc(sinSesion(), 'espacios/A/clientes/c1')));
    await assertFails(getDoc(doc(sinSesion(), 'espacios/A')));
  });

  it('un miembro crea datos en su espacio', async () => {
    await assertSucceeds(setDoc(doc(como(MIEMBRO_A), 'espacios/A/clientes/nuevo'), clienteNuevo()));
  });
});

describe('modelo anterior retirado', () => {
  it('ni siquiera el antiguo admin lee la agencia única', async () => {
    await assertFails(getDoc(doc(como(LEGACY_ADMIN), 'agencia/principal/clientes/legacy1')));
  });

  it('ni siquiera el antiguo admin lee la lista de miembros antigua', async () => {
    await assertFails(getDocs(collection(como(LEGACY_ADMIN), 'miembros')));
  });

  it('nadie lee los datos antiguos de usuarios/{uid}', async () => {
    await assertFails(getDoc(doc(como(EXTERNO), `usuarios/${EXTERNO}/clientes/x`)));
  });
});

describe('plataforma', () => {
  it('lee el documento de cada espacio', async () => {
    await assertSucceeds(getDoc(doc(como(PLATAFORMA), 'espacios/A')));
  });

  it('no lee los clientes de ningún espacio', async () => {
    await assertFails(getDoc(doc(como(PLATAFORMA), 'espacios/A/clientes/c1')));
  });

  it('no lee los miembros de ningún espacio', async () => {
    await assertFails(getDocs(collection(como(PLATAFORMA), 'espacios/A/miembros')));
  });

  it('no lee los eventos de ningún espacio', async () => {
    await assertFails(getDoc(doc(como(PLATAFORMA), 'espacios/A/eventos/e1')));
  });

  it('da de alta un espacio nuevo', async () => {
    await assertSucceeds(setDoc(doc(como(PLATAFORMA), 'espacios/E'), espacioNuevo('Espacio E')));
  });

  it('cambia el estado de pago de un espacio', async () => {
    await assertSucceeds(updateDoc(doc(como(PLATAFORMA), 'espacios/A'), { estadoPago: 'impagado' }));
  });

  it('no cambia el nombre ni otros datos de un espacio', async () => {
    await assertFails(updateDoc(doc(como(PLATAFORMA), 'espacios/A'), { nombre: 'Otro nombre' }));
  });

  it('no borra un espacio activo', async () => {
    await assertFails(deleteDoc(doc(como(PLATAFORMA), 'espacios/A')));
  });

  it('no borra un espacio impagado: primero hay que suspenderlo', async () => {
    await assertFails(deleteDoc(doc(como(PLATAFORMA), 'espacios/C')));
  });

  it('borra un espacio suspendido', async () => {
    await assertSucceeds(deleteDoc(doc(como(PLATAFORMA), 'espacios/D')));
  });

  it('un dueño no borra su propio espacio, aunque esté suspendido', async () => {
    await assertFails(deleteDoc(doc(como(MIEMBRO_D), 'espacios/D')));
  });

  it('un usuario normal no da de alta espacios', async () => {
    await assertFails(setDoc(doc(como(EXTERNO), 'espacios/E'), espacioNuevo('Espacio E')));
  });

  it('un dueño no cambia el estado de pago de su propio espacio', async () => {
    await assertFails(updateDoc(doc(como(DUENO_A), 'espacios/A'), { estadoPago: 'activo' }));
  });
});

describe('estados de pago', () => {
  it('impagado: el miembro puede leer sus datos', async () => {
    await assertSucceeds(getDoc(doc(como(MIEMBRO_C), 'espacios/C/clientes/c1')));
  });

  it('impagado: el miembro no puede escribir', async () => {
    await assertFails(setDoc(doc(como(MIEMBRO_C), 'espacios/C/clientes/nuevo'), clienteNuevo()));
  });

  it('suspendido: el miembro no lee sus datos', async () => {
    await assertFails(getDoc(doc(como(MIEMBRO_D), 'espacios/D/clientes/c1')));
  });

  it('suspendido: el miembro sí ve el documento del espacio para saber su estado', async () => {
    await assertSucceeds(getDoc(doc(como(MIEMBRO_D), 'espacios/D')));
  });

  it('al reactivarse, el miembro vuelve a escribir', async () => {
    await assertSucceeds(updateDoc(doc(como(PLATAFORMA), 'espacios/C'), { estadoPago: 'activo' }));
    await assertSucceeds(setDoc(doc(como(MIEMBRO_C), 'espacios/C/clientes/nuevo'), clienteNuevo()));
  });
});

describe('equipo e invitaciones', () => {
  it('el dueño invita a un miembro de su espacio', async () => {
    await assertSucceeds(
      setDoc(doc(como(DUENO_A), `invitaciones/A__${NUEVO}`), {
        espacioId: 'A',
        email: NUEVO,
        rol: 'miembro',
        creadoPor: DUENO_A,
        creadoEn: AHORA,
      }),
    );
  });

  it('el dueño no invita a nadie como dueño', async () => {
    await assertFails(
      setDoc(doc(como(DUENO_A), `invitaciones/A__${NUEVO}`), {
        espacioId: 'A',
        email: NUEVO,
        rol: 'dueno',
        creadoPor: DUENO_A,
        creadoEn: AHORA,
      }),
    );
  });

  it('un miembro no invita a nadie', async () => {
    await assertFails(
      setDoc(doc(como(MIEMBRO_A), `invitaciones/A__${NUEVO}`), {
        espacioId: 'A',
        email: NUEVO,
        rol: 'miembro',
        creadoPor: MIEMBRO_A,
        creadoEn: AHORA,
      }),
    );
  });

  it('un dueño no invita en otro espacio', async () => {
    await assertFails(
      setDoc(doc(como(DUENO_A), `invitaciones/B__${NUEVO}`), {
        espacioId: 'B',
        email: NUEVO,
        rol: 'miembro',
        creadoPor: DUENO_A,
        creadoEn: AHORA,
      }),
    );
  });

  it('la plataforma invita al dueño de un espacio nuevo', async () => {
    await assertSucceeds(setDoc(doc(como(PLATAFORMA), 'espacios/E'), espacioNuevo('Espacio E')));
    await assertSucceeds(
      setDoc(doc(como(PLATAFORMA), 'invitaciones/E__responsable@ejemplo.test'), {
        espacioId: 'E',
        email: 'responsable@ejemplo.test',
        rol: 'dueno',
        creadoPor: PLATAFORMA,
        creadoEn: AHORA,
      }),
    );
  });

  it('la invitación no se puede crear con un id que no corresponde', async () => {
    await assertFails(
      setDoc(doc(como(DUENO_A), 'invitaciones/A__otro@ejemplo.test'), {
        espacioId: 'A',
        email: NUEVO,
        rol: 'miembro',
        creadoPor: DUENO_A,
        creadoEn: AHORA,
      }),
    );
  });

  it('el invitado se une con su invitación', async () => {
    await sembrarInvitacion('A', NUEVO, 'miembro');
    await assertSucceeds(
      setDoc(doc(como(NUEVO), `espacios/A/miembros/${NUEVO}`), { rol: 'miembro', creadoEn: AHORA }),
    );
    await assertSucceeds(getDoc(doc(como(NUEVO), 'espacios/A/clientes/c1')));
  });

  it('sin invitación no se puede unir a un espacio', async () => {
    await assertFails(
      setDoc(doc(como(EXTERNO), `espacios/A/miembros/${EXTERNO}`), { rol: 'miembro', creadoEn: AHORA }),
    );
  });

  it('no se puede usar la invitación de otra persona', async () => {
    await sembrarInvitacion('A', NUEVO, 'miembro');
    await assertFails(
      setDoc(doc(como(EXTERNO), `espacios/A/miembros/${NUEVO}`), { rol: 'miembro', creadoEn: AHORA }),
    );
  });

  it('el invitado no puede unirse con un rol más alto que el de la invitación', async () => {
    await sembrarInvitacion('A', NUEVO, 'miembro');
    await assertFails(
      setDoc(doc(como(NUEVO), `espacios/A/miembros/${NUEVO}`), { rol: 'dueno', creadoEn: AHORA }),
    );
  });

  it('no se puede unir a un espacio con pago impagado', async () => {
    await sembrarInvitacion('C', NUEVO, 'miembro');
    await assertFails(
      setDoc(doc(como(NUEVO), `espacios/C/miembros/${NUEVO}`), { rol: 'miembro', creadoEn: AHORA }),
    );
  });

  it('el dueño da de baja a un miembro de su espacio', async () => {
    await assertSucceeds(deleteDoc(doc(como(DUENO_A), `espacios/A/miembros/${MIEMBRO_A}`)));
  });

  it('un miembro no da de baja al dueño', async () => {
    await assertFails(deleteDoc(doc(como(MIEMBRO_A), `espacios/A/miembros/${DUENO_A}`)));
  });

  it('un miembro se da de baja a sí mismo', async () => {
    await assertSucceeds(deleteDoc(doc(como(MIEMBRO_A), `espacios/A/miembros/${MIEMBRO_A}`)));
  });

  it('un dueño no gestiona el equipo de otro espacio', async () => {
    await assertFails(deleteDoc(doc(como(DUENO_A), `espacios/B/miembros/${DUENO_B}`)));
  });
});

describe('espacio de cada persona y listado de invitaciones', () => {
  // Acepta la invitación: alta del miembro, espacio de la persona y borrado de la invitación, en un solo lote.
  async function aceptarInvitacion(email, espacioId) {
    const db = como(email);
    const lote = writeBatch(db);
    lote.set(doc(db, 'espacios', espacioId, 'miembros', email), { rol: 'miembro', creadoEn: AHORA });
    lote.set(doc(db, 'espacioDeUsuario', email), { espacioId, creadoEn: AHORA });
    lote.delete(doc(db, 'invitaciones', `${espacioId}__${email}`));
    return lote.commit();
  }

  it('el invitado acepta la invitación en un solo lote', async () => {
    await sembrarInvitacion('A', NUEVO, 'miembro');
    await assertSucceeds(aceptarInvitacion(NUEVO, 'A'));
    await assertSucceeds(getDoc(doc(como(NUEVO), 'espacioDeUsuario', NUEVO)));
  });

  it('no se puede registrar un espacio sin invitación', async () => {
    await assertFails(setDoc(doc(como(EXTERNO), 'espacioDeUsuario', EXTERNO), { espacioId: 'A', creadoEn: AHORA }));
  });

  it('una persona ya asignada no cambia de espacio', async () => {
    await sembrarInvitacion('A', NUEVO, 'miembro');
    await aceptarInvitacion(NUEVO, 'A');
    await sembrarInvitacion('B', NUEVO, 'miembro');
    await assertFails(setDoc(doc(como(NUEVO), 'espacioDeUsuario', NUEVO), { espacioId: 'B', creadoEn: AHORA }));
  });

  it('nadie lee el espacio de otra persona', async () => {
    await assertFails(getDoc(doc(como(EXTERNO), 'espacioDeUsuario', MIEMBRO_A)));
  });

  it('la plataforma lee su propio registro, pero no el de otra persona', async () => {
    await assertSucceeds(getDoc(doc(como(PLATAFORMA), 'plataforma', PLATAFORMA)));
    await assertFails(getDoc(doc(como(EXTERNO), 'plataforma', PLATAFORMA)));
  });

  it('el dueño lista las invitaciones de su espacio', async () => {
    await sembrarInvitacion('A', NUEVO, 'miembro');
    await assertSucceeds(getDocs(query(collection(como(DUENO_A), 'invitaciones'), where('espacioId', '==', 'A'))));
  });

  it('un miembro no lista las invitaciones de su espacio', async () => {
    await sembrarInvitacion('A', NUEVO, 'miembro');
    await assertFails(getDocs(query(collection(como(MIEMBRO_A), 'invitaciones'), where('espacioId', '==', 'A'))));
  });
});

describe('contenido dentro de un espacio', () => {
  it('no se puede firmar una nota con el email de otra persona', async () => {
    await assertFails(
      setDoc(doc(como(MIEMBRO_A), 'espacios/A/clientes/c1/notas/n1'), {
        tipo: 'nota',
        texto: 'Nota firmada por otro',
        autor: DUENO_A,
        creadoEn: AHORA,
      }),
    );
  });

  it('un miembro no borra un evento creado por el dueño', async () => {
    await assertFails(deleteDoc(doc(como(MIEMBRO_A), 'espacios/A/eventos/e1')));
  });

  it('el dueño borra un evento de su espacio', async () => {
    await assertSucceeds(deleteDoc(doc(como(DUENO_A), 'espacios/A/eventos/e1')));
  });
});
