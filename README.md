# CRM para agencias de IA

CRM personalizado para agencias de inteligencia artificial: leads, clientes, proyectos, comentarios y equipo, con datos compartidos entre los miembros de cada espacio de trabajo. Varios clientes pueden usar la misma aplicación, cada uno con su espacio aislado.

> **Estado:** en producción en https://crm-ivormontoyaia.web.app. Incluye landing, acceso con usuario y contraseña, recuperación de contraseña, panel con menú lateral, Inicio, Leads, Clientes, Calendario, Equipo y Mi perfil.

> **Aviso sobre `planning/`:** la carpeta [planning/](planning/README.md) es el resultado de una investigación en fuentes externas. **No es la planificación real del proyecto**: sirve solo como referencia. Las funcionalidades, prioridades y orden de implementación se deciden siempre con el responsable del proyecto, y los agentes deben preguntarle antes de tomar cualquier decisión basándose en esa carpeta.

## Documentación

- [AGENTS.md](AGENTS.md): instrucciones para agentes de IA que trabajen en el proyecto.
- [docs/ARQUITECTURA.md](docs/ARQUITECTURA.md): arquitectura, modelo de datos, reglas de acceso, decisiones y pendientes.
- [planning/](planning/README.md): investigación funcional y prioridades (referencia, no compromiso).

## Stack

- **Next.js 16** (App Router) con **React** y **TypeScript**, en exportación estática (`output: "export"`).
- **Tailwind CSS v4** y componentes de **shadcn/ui** (Base UI), en `src/components/ui/`.
- **Firebase**: Authentication (email y contraseña), Cloud Firestore (datos) y Hosting (publicación).

## Estructura

```
src/
├── app/
│   ├── page.tsx              Landing pública
│   ├── login/                Acceso y recuperación de contraseña
│   └── panel/                Área privada (requiere sesión y email verificado)
│       ├── layout.tsx        Menú lateral, verificación y control de acceso
│       ├── page.tsx          Inicio (resumen)
│       ├── leads/            Tablero de leads por etapa
│       ├── clientes/         Clientes → proyectos → comentarios
│       ├── equipo/           Miembros del espacio (solo dueño)
│       └── perfil/           Nombre, email y contraseña
├── components/               Componentes propios y de shadcn/ui
└── lib/
    ├── firebase.ts           Inicialización de Firebase (Auth y Firestore)
    ├── navegacion.ts         Pestañas del menú lateral
    ├── perfil.ts             Operaciones de la cuenta del usuario
    └── crm/                  Tipos y acceso a Firestore, por espacio
```

Para añadir una pestaña nueva: crea su página bajo `src/app/panel/` y añádela a `PESTANAS` en `src/lib/navegacion.ts`. Si solo debe verla el dueño del espacio, márcala con `soloDueno: true`.

## Configuración local

1. Instala dependencias: `npm install`.
2. Copia `.env.example` a `.env.local` y rellena los valores de la app web de Firebase (consola de Firebase → Configuración del proyecto → Tus apps). Este archivo no se sube a Git.
3. Arranca en desarrollo: `npm run dev` y abre http://localhost:3000.

Nunca subas `.env*` reales al repositorio: están excluidos en `.gitignore`.

## Cómo entra una persona en un espacio

1. La plataforma crea el espacio e invita a su dueño. La cuenta de la persona se crea a mano en **Firebase → Authentication → Usuarios → Agregar usuario**, con email y contraseña inicial.
2. El dueño del espacio la invita desde **Equipo** con su email. Entra como miembro.
3. La persona entra en https://crm-ivormontoyaia.web.app/login/, verifica su email, acepta la invitación desde el panel y puede cambiar la contraseña en **Mi perfil**. Si la olvida, usa **¿Olvidaste tu contraseña?**.

No hay registro público. Cada persona pertenece a un solo espacio.

## Scripts

| Comando | Qué hace |
|---|---|
| `npm run dev` | Servidor de desarrollo |
| `npm run build` | Genera la versión estática en `out/` |
| `npm run lint` | Revisión de código con ESLint |
| `npx tsc --noEmit` | Comprobación de tipos |
| `npm run test:reglas` | Pruebas de las reglas del modelo multiespacio contra el emulador de Firestore. Requiere Java 21 instalado |

## Despliegue en Firebase Hosting

```bash
npm run build
npx firebase-tools login      # una vez por equipo
npx firebase-tools deploy --only firestore:rules,hosting
```

El proyecto de Firebase es `crm-ivormontoyaia` (ver `.firebaserc`). La carpeta publicada es `out/`.

## Base de datos (Cloud Firestore)

Los datos de cada espacio viven en `espacios/{espacioId}` y su equipo en `espacios/{espacioId}/miembros/{email}`. Las reglas de `firestore.rules` permiten el acceso solo a miembros del espacio con el email verificado, y escribir solo si el pago está activo. El modelo completo está en [docs/ARQUITECTURA.md](docs/ARQUITECTURA.md).

## Seguridad

Este repositorio es público. No publiques contraseñas, tokens, claves privadas, credenciales de cuentas de servicio ni datos de clientes. Para reportar una vulnerabilidad, contacta con el responsable del proyecto en lugar de abrir un issue público.

## Licencia

Este proyecto se distribuye bajo la [GNU Affero General Public License v3.0](LICENSE) (AGPL-3.0). Si ejecutas una versión modificada de este software como servicio para terceros, debes poner a disposición de sus usuarios el código fuente de esa versión.
