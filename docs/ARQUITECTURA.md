# Arquitectura del CRM

> **Estado (diciembre 2026):** primera versión publicada en https://crm-ivormontoyaia.web.app. Cada espacio de trabajo tiene sus datos compartidos (modelo multiespacio, sección 9). Las funcionalidades pendientes se aprueban antes de desarrollarse (ver [planning/14-priorizacion.md](../planning/14-priorizacion.md)).

## 1. Principios

- **Modular:** cada funcionalidad vive en su propio módulo, con una interfaz clara.
- **Escalable:** se pueden añadir módulos sin reescribir los existentes.
- **Segura por defecto:** acceso solo para miembros con email verificado, reglas de Firestore restrictivas y mínimo privilegio.
- **Documentada:** cada decisión importante queda registrada aquí.

## 2. Infraestructura

| Servicio | Uso | Estado |
|---|---|---|
| Firebase Authentication | Inicio de sesión con email y contraseña, verificación de email y recuperación de contraseña. Las cuentas las crea el admin desde la consola | En uso |
| Cloud Firestore | Datos de cada espacio (`espacios/{id}`) y su equipo | En uso |
| Firebase Hosting | Publicación de la versión estática (`out/`) | En uso |
| Firestore Security Rules | Control de acceso a los datos (`firestore.rules`) | En uso. Pruebas automáticas con el emulador: `npm run test:reglas` |
| Cloud Functions | Recordatorios automáticos, emails y cálculos de servidor | Pendiente. Requiere plan Blaze |
| Firebase Storage | Documentos, adjuntos y entregables | Pendiente. Se activa cuando un módulo lo necesite |

## 3. Modelo de datos

### Datos de cada espacio

Todo lo siguiente vive dentro de `espacios/{espacioId}/`. El espacio de la agencia del responsable se llama `principal`.

```
clientes/{id}     { nombre, empresa, email, creadoEn }
proyectos/{id}    { clienteId, nombre, descripcion, estado, creadoEn, presupuesto?, fechaInicio?, fechaFin? }
comentarios/{id}  { proyectoId, texto, autor, creadoEn }
leads/{id}        { nombreContacto, empresa, email, telefono, origen, valorEstimado, responsable, etapa, notas, clienteId?, creadoEn, actualizadoEn }
eventos/{id}      { titulo, fecha, hora?, tipo, clienteId?, proyectoId?, notas?, creadoPor, creadoEn, ... }
```

- `etapa` de los leads: `nuevo`, `contactado`, `calificado`, `propuesta`, `negociacion`, `ganado`, `perdido`.
- `estado` de los proyectos: `activo`, `pausado`, `cerrado`.
- Ficha de entrega de cada cliente (subcolecciones del cliente, cargadas solo al abrir su ficha):

```
clientes/{id}/enlaces/{id}      { nombre, url, creadoEn }        url: solo http(s)
clientes/{id}/entregables/{id}  { texto, hecho, proyectoId?, creadoEn }
clientes/{id}/notas/{id}        { tipo: 'nota'|'solicitud', texto, autor, hecha?, proyectoId?, creadoEn }
```

- El `resumen` del cliente es un campo opcional del documento del cliente.
- Las **contraseñas no se guardan** en la ficha. Están pendientes de decidir cómo se almacenan (ver pendientes).
- El `autor` de un comentario debe coincidir con el email del usuario autenticado. Las reglas lo comprueban.

### Equipo de cada espacio

```
espacios/{espacioId}/miembros/{email}   { rol: 'dueno' | 'miembro', creadoEn, nombre? }
invitaciones/{espacioId}__{email}       { espacioId, email, rol, creadoPor, creadoEn }
espacioDeUsuario/{email}                { espacioId, creadoEn }
plataforma/{email}                      { rol: 'admin', creadoEn }
```

- El id del documento es el email en minúsculas.
- `dueno`: gestiona el equipo de su espacio (invita y quita miembros).
- `miembro`: trabaja con los datos del espacio. No gestiona el equipo.
- Cada persona tiene un solo espacio (`espacioDeUsuario`).
- `plataforma/{email}` lo crea el responsable a mano en la consola. La app no lo escribe.

### Datos de la versión anterior

- Retirados en el paso 8 (2026-12-17). Las reglas de `agencia/principal`, de `miembros/` global y de `usuarios/{uid}` ya no existen: nadie puede leerlos.
- El documento de `miembros/` del admin se conserva en la base de datos, sin uso.

## 4. Reglas de acceso

- Para leer o escribir en un espacio hace falta: sesión iniciada, **email verificado** (`request.auth.token.email_verified == true`) y un documento en `espacios/{espacioId}/miembros/{email}`. Escribir exige además `estadoPago: 'activo'`.
- Solo el dueño de un espacio invita y da de baja miembros, y no invita a otros dueños. La plataforma da de alta espacios y cambia su estado de pago; solo puede borrar un espacio ya suspendido (sección 9).
- Todo lo que no esté listado en `firestore.rules` queda denegado.
- El control de rutas del panel en el navegador es solo comodidad. La seguridad real está en las reglas.

## 5. Módulos implementados

| Módulo | Ruta | Descripción |
|---|---|---|
| Landing | `/` | Portada pública con fondo fijo y funcionalidades |
| Acceso | `/login/` | Inicio de sesión y recuperación de contraseña |
| Verificación | (pantalla del panel) | Bloquea el panel hasta verificar el email |
| Inicio | `/panel/` | Resumen de clientes, proyectos activos y comentarios |
| Leads | `/panel/leads/` | Tablero por etapas de negociación y conversión en cliente |
| Clientes | `/panel/clientes/` | Clientes → ficha de entrega (resumen, enlaces, entregables y notas/solicitudes) → proyectos (presupuesto y fechas) → comentarios |
| Calendario | `/panel/calendario/` | Reuniones, entregas y vencimientos del espacio, con exportación `.ics` |
| Equipo | `/panel/equipo/` | Invitaciones y bajas de miembros (solo dueño) |
| Plataforma | `/plataforma/` | Alta de espacios y estado de pago (solo la plataforma) |
| Mi perfil | `/panel/perfil/` | Nombre, cambio de email y de contraseña |

Los módulos aprobados pero no implementados están en `planning/`.

## 6. Decisiones aprobadas

| Tema | Decisión | Motivo |
|---|---|---|
| Alcance | CRM para **una sola agencia** con varios miembros (superada por la sección 9: espacios aislados) | Decisión del responsable |
| Idioma | **Español** en interfaz, documentación y nombres de dominio (`clientes`, `leads`); términos técnicos en inglés cuando son estándar | Decisión del responsable |
| Frontend | **Next.js 16 (App Router) con React y TypeScript, en exportación estática** (`output: "export"`), con Tailwind CSS v4 y shadcn/ui (Base UI) | Sustituye a Vite. Sin funciones de servidor, se despliega en Hosting sin plan Blaze |
| Datos y acceso | **Firebase Authentication + Cloud Firestore**, datos compartidos por espacio, miembros por email | Permite que el equipo trabaje sobre los mismos datos |
| Alta de usuarios | Sin registro público. El admin crea la cuenta en la consola y la añade en Equipo | Decisión del responsable: no hay registro abierto |
| Verificación de email | Obligatoria para entrar en el espacio | Decisión del responsable |
| Facturación | **Dentro del CRM.** Fase 1: facturas desde horas, retainers e hitos con numeración correlativa, impuestos y PDF. Fase 2: cobro con un proveedor de pagos | Decisión del responsable |
| Medición de tokens (fase 3) | Registro en código propio por cada llamada a un modelo, con tabla de precios y conciliación mensual | Las soluciones las construye la agencia |
| Licencia | **AGPL-3.0** (archivo `LICENSE`) | Código público que no puede usarse como servicio cerrado sin compartir las mejoras |

## 7. Pendientes

- [x] Pruebas automáticas de las reglas con el emulador de Firestore: `npm run test:reglas` (54 pruebas de aislamiento, pagos, invitaciones, plataforma y contenido, sobre `firestore.rules`). Requiere Java 21.
- [ ] Las pruebas usan `firebase-tools@14`: la versión 16 exige Java 25 para el emulador. Revisar al actualizar Java.
- [ ] Revisión fiscal de la facturación con un asesor del país de la agencia.
- [ ] Cloud Functions para recordatorios y emails automáticos (requiere plan Blaze).
- [ ] Firebase Storage para adjuntos (cuando se apruebe el módulo que lo necesite).
- [x] Retirar los avisos de importación y de copia de datos antiguos de la interfaz (paso 8, 2026-12-17).
- [x] Retirar la regla de lectura de `usuarios/{uid}` (paso 8, 2026-12-17).
- [x] Un dueño puede darse de baja aunque sea el último dueño de su espacio. Decisión del responsable: el espacio se queda sin dueño y la plataforma da de alta uno a mano.
- [x] Ocultar los botones de escritura cuando el espacio no tiene el pago activo (Clientes, ficha de cliente, Leads y Calendario). Se usa `puedeEscribir` del contexto, con la misma regla que `firestore.rules`. Equipo no cambia: sus reglas no exigen pago activo.
- [x] Enlace a `/plataforma/` en el menú, solo para quien está en `plataforma/{email}`. La página tiene un enlace de vuelta al panel.
- [ ] Revisión legal del plazo de conservación de los espacios suspendidos (sección 9.7).
- [x] Entrega de emails de Firebase: el de recuperación de contraseña llegó a Recibidos en Gmail (prueba del 2026-12-17). El de verificación no se ha probado.
- [x] Cambio de email de un miembro: la membresía y `espacioDeUsuario` quedan ligadas al email antiguo, así que la persona pierde el acceso hasta que el dueño la invite con el nuevo email. Decisión del responsable: avisar antes. En Mi perfil, quien tiene espacio ve un aviso y debe confirmarlo. El cambio no se bloquea.

## 8. Registro de cambios de arquitectura

| Fecha | Cambio | Motivo |
|---|---|---|
| 2026-11-19 | Creación del documento | Fase 0: estructura inicial |
| 2026-11-19 | Decisiones aprobadas: alcance, idioma, stack, facturación, medición de tokens y licencia | Confirmación del responsable |
| 2026-11-20 | Pestaña Clientes migrada de `localStorage` a Cloud Firestore, con reglas por usuario | Aprobación del responsable |
| 2026-12-08 | Datos compartidos en `agencia/principal`, miembros por email, dos roles y verificación obligatoria | Aprobación del responsable |
| 2026-12-16 | Leads, Equipo, Mi perfil, recuperación de contraseña y fondo de la landing y del acceso | Aprobación del responsable |
| 2026-12-16 | Borrado de datos de la fase anterior y de la agencia, conservando el admin | Decisión del responsable: empezar de cero |
| 2026-12-17 | Aprobada la sección 9: espacios aislados por cliente, plataforma con rol aparte y alta por invitación | Decisión del responsable |
| 2026-12-17 | Baja de espacios en dos fases (suspensión, exportación y borrado) solo por la plataforma | Decisión del responsable |
| 2026-12-17 | Datos de `agencia/principal` copiados a `espacios/principal` con los mismos ids, y reglas de transición desplegadas | Aprobación del responsable (paso 6) |
| 2026-12-17 | Borrados los 8 documentos de `agencia/principal`, tras recuento y confirmación explícita. `miembros/` no se tocó | Aprobación del responsable (paso 6) |
| 2026-12-17 | Retirado el modelo anterior: reglas de `agencia/principal`, `miembros/` y `usuarios/`, avisos de importación, funciones de migración y textos «agencia» | Aprobación del responsable (paso 8) |

## 9. Espacios aislados por cliente (aprobado e implementado)

> **Estado (2026-12-17):** aprobado por el responsable con las decisiones de la sección 9.7 e implementado y desplegado.
> - Reglas multiespacio y 54 pruebas de aislamiento (`npm run test:reglas`). Código de espacios, invitaciones, pantalla de plataforma (`/plataforma/`) y estados de pago.
> - Datos de `agencia/principal` copiados a `espacios/principal` (paso 6). El original se borró después, con confirmación explícita (paso 8).
> - Modelo anterior retirado en el paso 8: reglas, avisos de importación y funciones de migración.

### 9.1 Objetivo

Una sola aplicación que venderá el CRM a varios clientes. Cada cliente (**espacio**) tiene su propio equipo y sus propios datos. Los espacios no ven nada de otros espacios. El responsable de la plataforma gestiona las altas y el estado de pago, sin ver el contenido de los espacios.

Términos propuestos:
- **Espacio:** cuenta de un cliente externo. El espacio de la agencia del responsable se llama `principal`.
- **Equipo:** personas de un espacio. Roles dentro del espacio: `dueno` y `miembro`.
- **Plataforma:** el responsable del CRM. Tiene un rol aparte, fuera de cualquier espacio.

### 9.2 Modelo de datos propuesto

```
espacios/{espacioId}                        { nombre, responsableEmail, creadoEn, estadoPago: 'activo'|'pendiente'|'impagado'|'suspendido' }
espacios/{espacioId}/miembros/{email}       { rol: 'dueno'|'miembro', creadoEn, nombre? }
espacios/{espacioId}/clientes/{id}          (igual que hoy)
espacios/{espacioId}/proyectos/{id}         (igual que hoy)
espacios/{espacioId}/comentarios/{id}       (igual que hoy)
espacios/{espacioId}/leads/{id}             (igual que hoy)
espacios/{espacioId}/eventos/{id}           (igual que hoy)
espacios/{espacioId}/clientes/{id}/enlaces|entregables|notas   (igual que hoy)
invitaciones/{espacioId}__{email}           { espacioId, email, rol, creadoPor, creadoEn }
plataforma/{email}                          { rol: 'admin', creadoEn }   (solo el responsable)
```

- Los datos de cada espacio viven en su propia ruta. Las reglas de cada subcolección comprueban la pertenencia **a ese espacio**. Así no hace falta filtrar por espacio en las consultas, y un fallo en una consulta no mezcla datos.
- En Firestore, una regla sobre `espacios/{id}` **no da acceso** a sus subcolecciones. Por eso la plataforma puede leer el documento del espacio (nombre, responsable, alta, estado de pago) sin poder leer sus clientes ni sus miembros.
- `plataforma/{email}` lo crea el responsable a mano en la consola, igual que el primer admin de hoy.

### 9.3 Reglas de acceso propuestas

- **Miembro de un espacio:** sesión iniciada, email verificado y documento `espacios/{id}/miembros/{email}`. Solo puede leer y escribir dentro de ese espacio.
- **Dueño:** igual que un miembro, más gestionar el equipo de su espacio (invitar y quitar miembros).
- **Plataforma:** puede crear espacios, cambiar su `estadoPago`, leer el documento `espacios/{id}` y borrarlo solo si está suspendido (baja en dos fases, ver 9.7). No puede leer ni escribir subcolecciones de ningún espacio.
- **Estado de pago:**
  - `activo`: lectura y escritura.
  - `pendiente` y `impagado`: solo lectura.
  - `suspendido`: sin acceso.

  Esta escala es una propuesta. Hay que aprobarla.
- Todo lo que no esté en las reglas queda denegado, como hoy.

### 9.4 Alta de usuarios sin Cloud Functions

Crear cuentas con contraseña desde el panel exige el Admin SDK, es decir, Blaze. Propongo un alta por **invitación**, que funciona en el plan actual:

1. La plataforma crea el espacio y una invitación para el responsable.
2. La persona se registra con email y contraseña, y verifica su email.
3. Al entrar, la app comprueba si hay una invitación para su email. Si la hay, crea su documento de miembro. Las reglas lo permiten solo si la invitación existe y coincide con el email y el espacio.
4. El dueño del espacio invita a su equipo del mismo modo. La plataforma no interviene.

La alternativa es crear cuentas con Admin SDK en una Cloud Function. Es más cómoda, pero requiere Blaze y sería el primer uso de funciones en el proyecto.

### 9.5 Cambios sobre el código actual

- `rutaCrm` pasa a recibir el `espacioId`. El cambio de la ruta base del paso 2 deja este cambio en un único archivo.
- El contexto de datos (`CrmProvider`) lee el espacio del usuario a partir de su membresía.
- Nueva pantalla `/plataforma/` (solo para `plataforma/{email}`): listado de espacios con nombre, responsable, fecha de alta y estado de pago. Sin acceso a su contenido.
- `miembros/` global deja de usarse. Su contenido pasa a `espacios/principal/miembros/`, con rol `admin` → `dueno`. **Esta migración requiere tu confirmación previa**, según AGENTS §2.
- Los datos de `agencia/principal` se copian a `espacios/principal` antes de borrar nada. El borrado de los originales sigue el procedimiento de AGENTS §2: recuento, lista y confirmación.

### 9.6 Límites y riesgos a tener en cuenta

- **El propietario de la consola de Firebase puede leer todo.** Que la plataforma no vea nada se garantiza con las reglas para la app, pero el acceso por consola sigue existiendo. Para que ni siquiera el responsable pueda leer los datos hace falta cifrado en el navegador con una clave de cada espacio. Esto afecta también al gestor de contraseñas. Hay que decirlo claramente en la política de privacidad.
- **Pruebas de aislamiento:** antes de abrir la plataforma a otros clientes, hay que probar con el emulador que un miembro de un espacio no lee otro. Requiere instalar Java. Es requisito de aprobación, no opcional.
- **Cobros:** el estado de pago se cambia a mano en la fase inicial. Un proveedor de pagos que actualice ese estado por webhook necesita Cloud Functions (Blaze). Nunca se guardan datos de tarjeta en el CRM.
- **Legal (RGPD):** como plataforma tratarás datos personales de terceros. Hacen falta política de privacidad, términos de uso, contrato de encargado del tratamiento y exportación y borrado de los datos de cada espacio. Son documentos, no código, y deben revisarlos profesionales.
- **Licencia AGPL-3.0:** quien ejecute una versión modificada como servicio debe publicar sus cambios. Protege frente a copias cerradas, pero no impide que alguien monte un servicio con el código público si cumple la licencia.
- **Cuotas de Firestore:** el plan Spark tiene límites diarios de lecturas y escrituras. Con varios espacios activos, conviene revisarlos antes de abrir la plataforma.

### 9.7 Decisiones aprobadas

1. Subcolecciones por espacio (`espacios/{id}/...`) en lugar de un campo `espacioId` en cada documento. **Recomendación:** subcolecciones, por el aislamiento por ruta.
2. **Un espacio por usuario** en la primera fase. Varios espacios por persona se estudia después.
3. **Alta por invitación** en lugar de Admin SDK, para no requerir Blaze al empezar.
4. **Estados de pago** y su efecto (`pendiente` e `impagado` en solo lectura, `suspendido` sin acceso). El estado se cambia a mano hasta que haya pagos automáticos.
5. **Baja en dos fases** (decisión del responsable, 2026-12-17): solo la plataforma da de alta y de baja espacios. Primero se **suspende** el espacio (sus miembros pierden el acceso al momento y los datos se conservan). Después se **exporta** su contenido y, con confirmación explícita y recuento previo (AGENTS §2), se **borran** las subcolecciones y el documento. Las reglas solo permiten borrar el documento de un espacio suspendido. El borrado de subcolecciones lo hace el responsable con la herramienta de Firebase y sus credenciales, sin Cloud Functions. El plazo de conservación queda pendiente de revisión legal.
6. **Migración** de `agencia/principal` a `espacios/principal`, hecha el 2026-12-17 (paso 6). El documento antiguo de `miembros/` del admin se conserva; no se borra sin confirmación.
7. **Nombres:** "Espacio" y "Equipo", con roles `dueno` y `miembro`. Se evita "agentes" para no confundirlo con agentes de IA.
8. **Pantalla de plataforma** limitada a nombre, responsable, fecha de alta y estado de pago.
