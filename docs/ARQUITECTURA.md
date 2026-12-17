# Arquitectura del CRM

> **Estado (diciembre 2026):** primera versión publicada en https://crm-ivormontoyaia.web.app. La agencia trabaja con datos compartidos. Las funcionalidades pendientes se aprueban antes de desarrollarse (ver [planning/14-priorizacion.md](../planning/14-priorizacion.md)).

## 1. Principios

- **Modular:** cada funcionalidad vive en su propio módulo, con una interfaz clara.
- **Escalable:** se pueden añadir módulos sin reescribir los existentes.
- **Segura por defecto:** acceso solo para miembros con email verificado, reglas de Firestore restrictivas y mínimo privilegio.
- **Documentada:** cada decisión importante queda registrada aquí.

## 2. Infraestructura

| Servicio | Uso | Estado |
|---|---|---|
| Firebase Authentication | Inicio de sesión con email y contraseña, verificación de email y recuperación de contraseña. Las cuentas las crea el admin desde la consola | En uso |
| Cloud Firestore | Datos compartidos de la agencia y lista de miembros | En uso |
| Firebase Hosting | Publicación de la versión estática (`out/`) | En uso |
| Firestore Security Rules | Control de acceso a los datos (`firestore.rules`) | En uso. Pendiente de pruebas automáticas con el emulador |
| Cloud Functions | Recordatorios automáticos, emails y cálculos de servidor | Pendiente. Requiere plan Blaze |
| Firebase Storage | Documentos, adjuntos y entregables | Pendiente. Se activa cuando un módulo lo necesite |

## 3. Modelo de datos

### Datos compartidos de la agencia

```
agencia/principal/clientes/{id}     { nombre, empresa, email, creadoEn }
agencia/principal/proyectos/{id}    { clienteId, nombre, descripcion, estado, creadoEn, presupuesto?, fechaInicio?, fechaFin? }
agencia/principal/comentarios/{id}  { proyectoId, texto, autor, creadoEn }
agencia/principal/leads/{id}        { nombreContacto, empresa, email, telefono, origen, valorEstimado, responsable, etapa, notas, clienteId?, creadoEn, actualizadoEn }
```

- `etapa` de los leads: `nuevo`, `contactado`, `calificado`, `propuesta`, `negociacion`, `ganado`, `perdido`.
- `estado` de los proyectos: `activo`, `pausado`, `cerrado`.
- Ficha de entrega de cada cliente (subcolecciones del cliente, cargadas solo al abrir su ficha):

```
agencia/principal/clientes/{id}/enlaces/{id}      { nombre, url, creadoEn }        url: solo http(s)
agencia/principal/clientes/{id}/entregables/{id}  { texto, hecho, proyectoId?, creadoEn }
agencia/principal/clientes/{id}/notas/{id}        { tipo: 'nota'|'solicitud', texto, autor, hecha?, proyectoId?, creadoEn }
```

- El `resumen` del cliente es un campo opcional del documento del cliente.
- Las **contraseñas no se guardan** en la ficha. Están pendientes de decidir cómo se almacenan (ver pendientes).
- El `autor` de un comentario debe coincidir con el email del usuario autenticado. Las reglas lo comprueban.

### Miembros y roles

```
miembros/{email}   { rol: 'admin' | 'miembro', creadoEn, nombre? }
```

- El id del documento es el email en minúsculas.
- `admin`: gestiona los miembros (pestaña Equipo) y puede copiar datos antiguos.
- `miembro`: trabaja con leads, clientes, proyectos y comentarios. No ve Equipo.
- El primer admin se crea a mano en la consola de Firebase, porque las reglas exigen ser admin para añadir miembros.

### Datos de la versión anterior

- `usuarios/{uid}/...` contenía los datos de la fase anterior. Se borraron en diciembre de 2026 a petición del responsable.
- La regla de lectura para `usuarios/{uid}` sigue en `firestore.rules` para la copia antigua. Si ya no se necesita, se puede retirar.

## 4. Reglas de acceso

- Para leer o escribir en la agencia hace falta: sesión iniciada, **email verificado** (`request.auth.token.email_verified == true`) y un documento en `miembros/{email}`.
- Solo los admins pueden crear, modificar o borrar miembros.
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
| Equipo | `/panel/equipo/` | Alta y baja de miembros (solo admin) |
| Mi perfil | `/panel/perfil/` | Nombre, cambio de email y de contraseña |

Los módulos aprobados pero no implementados están en `planning/`.

## 6. Decisiones aprobadas

| Tema | Decisión | Motivo |
|---|---|---|
| Alcance | CRM para **una sola agencia** con varios miembros | Decisión del responsable |
| Idioma | **Español** en interfaz, documentación y nombres de dominio (`clientes`, `leads`); términos técnicos en inglés cuando son estándar | Decisión del responsable |
| Frontend | **Next.js 16 (App Router) con React y TypeScript, en exportación estática** (`output: "export"`), con Tailwind CSS v4 y shadcn/ui (Base UI) | Sustituye a Vite. Sin funciones de servidor, se despliega en Hosting sin plan Blaze |
| Datos y acceso | **Firebase Authentication + Cloud Firestore**, datos compartidos por agencia, miembros por email | Permite que el equipo trabaje sobre los mismos datos |
| Alta de usuarios | Sin registro público. El admin crea la cuenta en la consola y la añade en Equipo | Decisión del responsable: no hay registro abierto |
| Verificación de email | Obligatoria para entrar en la agencia | Decisión del responsable |
| Facturación | **Dentro del CRM.** Fase 1: facturas desde horas, retainers e hitos con numeración correlativa, impuestos y PDF. Fase 2: cobro con un proveedor de pagos | Decisión del responsable |
| Medición de tokens (fase 3) | Registro en código propio por cada llamada a un modelo, con tabla de precios y conciliación mensual | Las soluciones las construye la agencia |
| Licencia | **AGPL-3.0** (archivo `LICENSE`) | Código público que no puede usarse como servicio cerrado sin compartir las mejoras |

## 7. Pendientes

- [ ] Pruebas automáticas de las reglas con el emulador de Firestore (requiere instalar Java).
- [ ] Revisión fiscal de la facturación con un asesor del país de la agencia.
- [ ] Cloud Functions para recordatorios y emails automáticos (requiere plan Blaze).
- [ ] Firebase Storage para adjuntos (cuando se apruebe el módulo que lo necesite).
- [ ] Retirar los avisos de importación y de copia de datos antiguos de la interfaz.
- [ ] Retirar la regla de lectura de `usuarios/{uid}` cuando ya no se necesite.
- [ ] Revisar la entrega de emails de verificación y recuperación (algunos llegan a spam).
- [ ] Decidir si el cambio de email de un miembro requiere que el admin lo vuelva a añadir en Equipo (hoy pierde el acceso hasta entonces).

## 8. Registro de cambios de arquitectura

| Fecha | Cambio | Motivo |
|---|---|---|
| 2026-11-19 | Creación del documento | Fase 0: estructura inicial |
| 2026-11-19 | Decisiones aprobadas: alcance, idioma, stack, facturación, medición de tokens y licencia | Confirmación del responsable |
| 2026-11-20 | Pestaña Clientes migrada de `localStorage` a Cloud Firestore, con reglas por usuario | Aprobación del responsable |
| 2026-12-08 | Datos compartidos en `agencia/principal`, miembros por email, dos roles y verificación obligatoria | Aprobación del responsable |
| 2026-12-16 | Leads, Equipo, Mi perfil, recuperación de contraseña y fondo de la landing y del acceso | Aprobación del responsable |
| 2026-12-16 | Borrado de datos de la fase anterior y de la agencia, conservando el admin | Decisión del responsable: empezar de cero |
