# Instrucciones para agentes de IA

Este archivo es de lectura obligatoria para cualquier agente de IA que participe en el desarrollo de este proyecto. Revísalo antes de realizar cambios importantes.

## 1. Contexto del proyecto

- Es un CRM para agencias de inteligencia artificial, con datos compartidos entre los miembros de una agencia.
- El repositorio es **público**. Todo lo que se publique puede ser visto, copiado e indexado.
- Está **publicado** en https://crm-ivormontoyaia.web.app. Incluye landing, acceso, recuperación de contraseña, Inicio, Leads, Clientes, Equipo y Mi perfil.
- El desarrollo se hace **por fases**. Los módulos aprobados están en `docs/ARQUITECTURA.md`.
- **No implementes módulos nuevos** (facturación, costes de IA, portal, emails automáticos, etc.) sin aprobación expresa del responsable del proyecto.

## 1b. Reglas de desarrollo (Next.js, shadcn y Firebase)

- **Next.js 16 tiene cambios importantes.** Antes de escribir código de Next, lee la guía en `node_modules/next/dist/docs/`.
- La app es una **exportación estática** (`output: "export"`): no añadas rutas dinámicas sin `generateStaticParams`, ni Server Actions, ni route handlers, ni middleware. Eso requiere cambiar primero la arquitectura.
- Las rutas exportadas llevan barra final (`/panel/perfil/`). Al comparar rutas, quítala (ver `rutaSinBarra` en `app-sidebar.tsx`).
- Los componentes de **shadcn/ui** usan **Base UI**: para cambiar el elemento que renderiza un componente se usa la prop `render` (p. ej. `<Button render={<Link href="/" />} nativeButton={false}>`). Si el elemento no es un `<button>`, añade `nativeButton={false}`.
- El componente `Card` dibuja su contorno con `ring`, no con `border`. Para cambiar el borde usa `ring-*`.
- En móvil el menú lateral es una capa: al elegir una pestaña debe cerrarse con `setOpenMobile(false)`.
- Un **token de sesión antiguo** no refleja el `email_verified` nuevo: tras verificar, pide un token nuevo (`getIdToken(true)`). Las reglas leen ese campo.
- La protección de rutas del panel se hace en cliente. Eso es una comodidad, no seguridad: la seguridad real está en `firestore.rules`.
- Antes de dar algo por bueno: `npx tsc --noEmit`, `npm run lint` y `npm run build`.

## 2. Infraestructura: Firebase

- Proyecto: `crm-ivormontoyaia`. Servicios en uso: **Authentication** (email y contraseña), **Cloud Firestore** (`agencia/principal` y `miembros`) y **Hosting** (`out/`).
- Pendientes, sin activar: Cloud Functions (requiere plan Blaze) y Storage.
- Las **reglas** (`firestore.rules`) son parte del código: deben versionarse y revisarse. Nunca dejes reglas abiertas.
- La API key del SDK cliente es pública por diseño; la seguridad está en las reglas. Las credenciales de administración **nunca** van al repositorio.

### Datos y operaciones con Firestore

- **Nunca borres datos de producción sin una confirmación explícita** que liste exactamente qué se borra (colección, número de documentos y ids). El borrado no tiene vuelta atrás.
- Antes de cualquier borrado, cuenta los documentos con una lectura y muestra el resultado.
- No modifiques `miembros/` sin confirmación: una baja mal hecha deja a la agencia sin acceso. El admin (`ivormontoya@gmail.com`) no se debe borrar.
- Los datos de prueba también son de producción: la app de local usa la misma base de datos.

## 3. Arquitectura y convenciones

- Respeta `docs/ARQUITECTURA.md`. Si una tarea exige cambiarla, propón el cambio primero y espera aprobación.
- Mantén los módulos desacoplados: cada pestaña se añade en `src/app/panel/` y en `PESTANAS`.
- **Idioma:** interfaz, documentación y nombres de dominio en **español**. Los términos técnicos estándar pueden ir en inglés.
- **Stack aprobado:** Next.js (exportación estática), React y TypeScript; Firebase Authentication, Cloud Firestore y Hosting. No cambies el stack sin aprobación.
- **Facturación** vive dentro del CRM. No implementes cobro con tarjeta propio: usa un proveedor de pagos cuando llegue esa fase.
- Si añades un campo a un documento de Firestore, añádelo también a la regla (`hasOnly`) y, si es opcional, trátalo como ausente en los documentos antiguos.
- No añadas dependencias nuevas sin justificarlo en el mensaje de commit o en la documentación.

## 4. Prioridades

En orden:

1. **Seguridad.**
2. **Calidad del código.**
3. **Documentación.**
4. Velocidad de entrega.

## 5. Reglas de seguridad del repositorio público

- **No publiques** contraseñas, tokens, credenciales, claves privadas ni cuentas de servicio.
- **No subas archivos `.env`** con valores reales. Usa `.env.example` con variables de ejemplo sin secretos.
- **No subas datos personales ni información privada de clientes**, ni siquiera en ejemplos, fixtures o capturas. Usa datos ficticios.
- Antes de **cada commit y cada push**:
  1. Revisa `git status` y `git diff --staged`.
  2. Añade solo los archivos que tocas por su nombre. **No uses `git add -A`**: en la raíz hay archivos que no son del proyecto.
  3. Busca patrones de secretos (`api_key`, `secret`, `token`, `BEGIN PRIVATE KEY`, `"type": "service_account"`).
- Si detectas un secreto ya publicado, **avisa de inmediato** al responsable. Hay que rotar la credencial; borrarla en un commit posterior no basta.
- No hagas `push` ni despliegues sin confirmación explícita del responsable del proyecto.

## 6. Calidad y documentación

- Todo cambio funcional debe incluir o actualizar la documentación afectada (`README.md`, `docs/ARQUITECTURA.md`, este archivo).
- Los mensajes de commit deben describir el *porqué* del cambio, en una línea clara en imperativo y con la línea `Co-Authored-By` que indique el sistema.
- Si una tarea no se puede verificar (tests, emulador, reglas), dilo explícitamente en lugar de darla por buena. Hoy las reglas se validan al desplegarlas, pero no tienen pruebas automáticas (falta Java para el emulador).

## 7. Flujo de trabajo

1. Lee `AGENTS.md` y `docs/ARQUITECTURA.md`.
2. Confirma qué fase del proyecto corresponde a la tarea. Si no está definida, pregunta.
3. Haz cambios pequeños y revisables. Prueba en local con `npm run dev`.
4. Ejecuta `tsc`, `lint` y `build`, y revisa la seguridad antes de confirmar el cambio.
5. Documenta lo que haya cambiado.
6. Pide confirmación antes de hacer commit, push o despliegue, y antes de cualquier borrado en Firestore.
