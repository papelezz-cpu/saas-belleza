@AGENTS.md

# CLAUDE.md — Guía maestra del proyecto

> Este documento es la fuente de verdad para cualquier agente (Claude Code, Cursor, etc.) que trabaje en este repositorio. Antes de generar código, piensa antes de actuar, lee los archivos antes de escribir código, edita solo lo que cambia, no reescribas archivos enteros, no releas archivos que ya hayas leído salvo que hayan cambiado, no repitas código sin cambios en tus respuestas, sin preámbulos, sin resúmenes al final, sin explicar lo obvio, testea antes de dar por terminado. **lee este archivo completo**. Si una sección está marcada como `TODO`, **no inventes la respuesta**: pregunta al humano o deja el código con un `TODO` visible.



---

## 1. Contexto del producto

Plataforma SaaS premium **multi-tenant** para barberías y salones de estética, posicionada como "Stripe + marca de lujo". El producto cubre cuatro frentes operativos:

- Gestión de citas (agendadas y walk-in con cola).
- Administración de personal (horarios, ausencias, especialidades).
- Control de ingresos por servicio.
- Experiencia de reserva pública para el cliente final.

La sensación del producto debe ser **premium pero técnica**: claro, usable, sin saturación visual, sin estética genérica de plantilla.

---

## 2. Stack técnico

### Frontend
- **Next.js 16.2.4** con **App Router** y **React 19.2.4**.
- ⚠️ **Aviso crítico:** Next.js 16.x tiene breaking changes respecto a versiones anteriores (params async, cookies/headers async, cambios de caching por defecto). **Antes de generar código que use APIs del framework, consulta la doc local en `node_modules/next/dist/docs/`**. No te bases en patrones de Next 13/14/15 de memoria.

### Backend
- **Supabase** como BaaS único. No existe servidor backend propio.
- Las **Server Actions** de Next.js son la vía principal de mutación; acceden a Supabase vía `@supabase/ssr`.
- `pg` está instalado solo como devDependency para scripts puntuales contra la DB.
- **TODO:** documentar la convención exacta de Server Actions vs Route Handlers (¿hay `/api/*` para webhooks o integraciones externas? ¿todas las lecturas pasan por Server Components?).

### Base de datos
- **PostgreSQL** en Supabase Cloud.
- **Sin ORM**. Se usa el cliente JS de Supabase directamente.
- **Sin archivos de migración en el repo.** El schema vive en Supabase Cloud y en `src/lib/supabase/types.ts`. **Ese archivo es la fuente de verdad para tipos**.
- **TODO:** confirmar si RLS (Row Level Security) está activo. Si lo está, documentar las políticas o al menos el modelo mental ("toda query confía en RLS para filtrar por tenant" vs "filtramos manualmente por `tenant_id` en cada query"). Esto cambia radicalmente cómo se escribe el código.

### Hosting
- No declarado en el código. Asumir Vercel salvo confirmación contraria.

### Arquitectura
- Monorepo único, App Router con estas rutas conocidas:
  - `/dashboard` — panel del dueño de negocio y empleados.
  - `/superadmin` — panel interno (solo para el equipo de la plataforma).
  - `/[slug]` — espacio público/operativo del tenant identificado por slug.
  - `/pantalla/[slug]` — pantalla pública para el cliente final (probablemente reserva).
- **TODO:** confirmar el rol exacto de cada ruta y si `/pantalla/[slug]` requiere autenticación del cliente final o es totalmente pública.

---

## 3. Librerías y tooling

| Categoría | Librería | Notas |
|---|---|---|
| Estilos | **Tailwind CSS v4** | Config CSS-first en `globals.css`. **NO existe `tailwind.config.js`**. Usar sintaxis `@theme inline {}` y variables CSS nativas. **No usar `theme()` ni helpers de v3**. |
| Componentes | **shadcn/ui v4.6** + **@base-ui/react 1.4** | Base-UI es la capa headless (del equipo MUI). |
| Iconos | **lucide-react 1.12** | No introducir otros sets. |
| Animación | **tw-animate-css** | CSS puro vía Tailwind. **No agregar Framer Motion ni GSAP** sin discutirlo. |
| Formularios | _Ninguna librería_ | `useState` nativo. **TODO:** decidir si es permanente o si se introducirá `react-hook-form` cuando aparezca el primer formulario complejo. |
| Validación | _Ninguna librería_ | Sin Zod ni Yup. **TODO:** misma decisión. Recomendación: introducir Zod en cuanto haya el primer formulario con más de 3 campos o cualquier Server Action que reciba input del usuario. |
| Utilidades CSS | `clsx` + `tailwind-merge` + `class-variance-authority` (CVA) | Patrón estándar de shadcn. Variantes de componente siempre con CVA. |
| Fechas | **date-fns v4** | No usar `dayjs` ni `moment`. |
| Gráficas | **recharts v3** | Para KPIs del dashboard. |
| Toasts | **sonner v2** | Único sistema de notificaciones efímeras. |

---

## 4. Roles y multi-tenancy

### Roles
- **superadmin** — equipo de la plataforma. Acceso a `/superadmin`, activa módulos por tenant, supervisa todo.
- **tenant_admin** — dueño del negocio (barbería / salón). Configura horarios, servicios, empleados.
- **staff** — empleado del negocio (barbero, estilista). _**TODO:** confirmar si tiene rol propio en `profiles` o si se identifica solo vía la tabla `staff` sin login propio._
- **cliente final** — persona que reserva. _**TODO:** confirmar si requiere cuenta o si reserva como invitado en `/pantalla/[slug]`._

### Multi-tenancy
- Cada tenant tiene un `slug` (en `tenants.slug`) que aparece en URLs públicas.
- **Toda tabla de negocio incluye `tenant_id`**. Toda query debe respetar ese aislamiento.
- **TODO:** documentar el mecanismo exacto de identificación del tenant en cada request:
  - ¿Se resuelve `slug → tenant_id` en un middleware o layout?
  - ¿RLS hace el filtrado automático según el `auth.uid()` del usuario?
  - ¿Las Server Actions reciben `tenant_id` explícito o lo derivan del contexto?

### Activación de módulos
- La tabla `tenant_modules` controla qué funcionalidades ve cada tenant (`module_key`, `is_active`).
- **Antes de renderizar cualquier funcionalidad opcional, verificar el flag.**
- **TODO:** listar los `module_key` válidos actuales (cola walk-in, recordatorios WhatsApp, reservas grupales, etc.).

### Onboarding de un nuevo negocio
1. El dueño contrata la plataforma.
2. Se crea su cuenta en `profiles` con rol `tenant_admin`.
3. Se configuran horarios, servicios y empleados (con asesoría del equipo).
4. El superadmin activa los módulos correspondientes en `tenant_modules`.
5. Se personaliza branding/diseño del tenant.
6. Capacitación al cliente.
7. El negocio empieza a recibir citas.

---

## 5. Modelo de datos

> **Fuente de verdad:** `src/lib/supabase/types.ts`. Si hay discrepancia entre este documento y `types.ts`, `types.ts` gana. Si encuentras una discrepancia, repórtala.

### Core del negocio
| Tabla | Rol | Campos clave |
|---|---|---|
| `tenants` | Negocio | `id`, `name`, `business_type`, `slug`, `brand_color`, `booking_mode` |
| `profiles` | Usuario admin | `id` (= Supabase auth UID), `tenant_id`, `role` (`superadmin` \| `tenant_admin`) |
| `tenant_modules` | Feature flags | `tenant_id`, `module_key`, `is_active` |

### Personal
| Tabla | Rol | Campos clave |
|---|---|---|
| `staff` | Empleado | `tenant_id`, `full_name`, `speciality`, `is_active` |
| `staff_services` | M:N empleado↔servicio | `staff_id`, `service_id` |
| `staff_schedules` | Horario semanal | `staff_id`, `day_of_week`, `start_time`, `end_time`, `break_start`, `break_end` |
| `staff_absences` | Ausencias/vacaciones | `staff_id`, `date_start`, `date_end`, `type` |

### Servicios y clientes
| Tabla | Rol | Campos clave |
|---|---|---|
| `services` | Servicio ofrecido | `tenant_id`, `name`, `duration_minutes`, `price`, `is_active` |
| `customers` | Cliente final | `tenant_id`, `full_name`, `phone`, `email`, `notes` |

### Citas y cola
| Tabla | Rol | Campos clave |
|---|---|---|
| `appointments` | Cita | `customer_id`, `service_id`, `staff_id`, `scheduled_at`, `status`, `source`, `group_booking_id` |
| `queue_entries` | Walk-in | `tenant_id`, `customer_name`, `position`, `status`, `arrived_at` |

### Finanzas
| Tabla | Rol | Campos clave |
|---|---|---|
| `income_records` | Pago | `appointment_id`, `amount`, `payment_method` (`efectivo` \| `transferencia` \| `tarjeta`) |

### Recordatorios
| Tabla | Rol |
|---|---|
| `whatsapp_reminders` | Log de mensajes WhatsApp enviados |
| `reminder_configs` | Configuración por tenant (canal, horas antes, mensaje) |
| `reminder_logs` | Historial completo de recordatorios |

### Diagrama de relaciones
```txt
tenants
├── tenant_modules
├── profiles (admin users)
├── services
│   └── staff_services
├── customers
├── staff
│   ├── staff_services
│   ├── staff_schedules
│   └── staff_absences
├── appointments
│   ├── → customers
│   ├── → services
│   ├── → staff
│   └── group_booking_id (sin tabla propia aún)
├── queue_entries
├── income_records
│   ├── → appointments
│   ├── → services
│   └── → customers
├── reminder_configs
├── reminder_logs
│   └── → appointments
└── whatsapp_reminders
    └── → appointments
```

### Entidades ausentes (no inventar tablas)
| Entidad ausente | Impacto / regla para el agente |
|---|---|
| `group_bookings` | `appointments.group_booking_id` existe pero **no hay tabla referenciada**. No asumir su forma. Si se necesita reserva grupal, **detenerse y preguntar**. |
| `service_categories` | Los servicios no tienen categoría. No agregar columna sin discutir. |
| `promotions` / `discounts` | No existe sistema de descuentos. No inventar. |
| `reviews` / `ratings` | No existen valoraciones. |
| `generic_notifications` | Solo WhatsApp + email vía `reminder_logs`. |
| `media` / `gallery` | No hay galería de trabajos. |

### Observaciones técnicas
- No existe diagrama `.sql` ni archivos de migración en el repositorio.
- El schema actualmente vive únicamente en: `src/lib/supabase/types.ts` y Supabase Cloud.
- **Regla:** si el agente necesita modificar el schema, **debe pedirlo explícitamente** y proponer la migración como SQL revisable, no aplicarla en silencio.

---

## 6. Principios de diseño (obligatorios)

1. La interfaz siempre debe ser **clara, limpia y estructurada**.
2. Diseño **basado en tarjetas** (card-based UI).
3. **Mucho espacio en blanco**. La densidad nunca supera lo necesario.
4. Evitar saturación visual.
5. **Jerarquía visual clara** (titular > subtítulo > cuerpo > meta).
6. El diseño debe sentirse **premium**, no genérico ni de plantilla.
7. Microinteracciones suaves, hover sutil, transiciones rápidas. Nada exagerado.

### Estructura base de pantalla (no modificar)
- Sidebar a la izquierda.
- Header superior.
- Contenido en cards dentro de un grid limpio y consistente.

### Sistema visual
- **Bordes redondeados:** 10–14 px. **TODO:** fijar el valor exacto por tipo de elemento (card / botón / input).
- **Sombras:** muy sutiles, máximo dos niveles. **TODO:** definir tokens concretos (`shadow-sm`, `shadow-md`).
- **Sin bordes pesados.**
- **Espaciado amplio** entre elementos.

### Tipografía
- Elegante, moderna, alta legibilidad, jerarquía clara.
- **TODO:** elegir y fijar la familia tipográfica (sugerencias: Inter o Geist para sans; agregar una serif refinada como Fraunces o similar solo si se quiere reforzar el "lujo" en titulares).
- **TODO:** definir escala de tamaños (recomendado: 12 / 14 / 16 / 18 / 24 / 32 / 48).

---

## 7. Sistema de temas

El producto soporta personalización **acotada**. El tenant elige dentro de temas premium ya definidos; **nunca tiene libertad total de color**.

### Reglas duras
- Máximo **2 colores principales + 1 acento**.
- Evitar colores saturados.
- Mantener contraste alto (apuntar a WCAG AA mínimo).

### Tema 1 — Barbería lujo
- Negro `#0D0D0D` · Gris oscuro `#2A2A2A` · Dorado `#C6A15B` · Blanco `#FFFFFF`.

### Tema 2 — Estética femenina
- Beige `#F5EDE6` · Rosa suave `#E8CFCB` · Gris claro `#D9D9D9` · Texto `#2B2B2B`.

### Tema 3 — Tech minimal
- Blanco `#FFFFFF` · Gris `#F4F4F5` · Azul `#4F46E5` · Texto `#111827`.

### Implementación
- **TODO:** definir el mecanismo exacto de switch de temas en Tailwind v4. Opciones razonables:
  - Atributo `data-theme="luxury|feminine|tech"` en `<html>` con bloques `@theme` por selector.
  - Variables CSS sobreescritas en `:root[data-theme=...]`.
- El `brand_color` de `tenants` permite ajuste fino dentro del tema elegido. **No** debe permitir colores arbitrarios fuera de la paleta.

---

## 8. Componentes y patrones de UI

### Base obligatoria
- Cards con **padding amplio**.
- Botones claros y visibles, jerarquizados (primario / secundario / ghost / destructivo).
- Inputs simples y elegantes.
- Iconos minimalistas (lucide-react).
- Variantes de componente siempre con **CVA**.

### Estados de UI requeridos en cada vista de datos
Cualquier componente que liste o muestre datos debe contemplar **los cuatro estados**:
1. **Loading** — preferir skeletons sobre spinners para listas y cards.
2. **Empty** — mensaje claro + CTA cuando aplique (ej. "Aún no tienes citas. Crear la primera").
3. **Error** — mensaje legible + acción de reintento.
4. **Success/data** — el estado normal.

### Notificaciones
- **Sonner** para toasts. No introducir otro sistema.
- Mensajes en español, tono profesional, sin signos exclamación excesivos.

### Modales y drawers
- **TODO:** elegir el patrón canónico (Dialog de shadcn vs Drawer en mobile). Documentar cuándo usar cada uno.

---

## 9. Dashboard del admin

- Estilo SaaS minimalista (referencia: Stripe).
- Debe incluir:
  - **KPI cards** (ingresos, citas del día, ocupación, etc.).
  - **Calendario de citas**.
  - **Actividad reciente**.
- Enfocado a productividad: el dueño debe entender el estado del negocio en menos de 5 segundos al abrir.

---

## 10. Experiencia de reserva (cliente final)

Flujo en **stepper** de 4 pasos:
1. Servicio.
2. Personal.
3. Fecha y hora.
4. Confirmación.

Reglas:
- Cada paso en su propia card, sin scroll innecesario.
- Validación inmediata al avanzar.
- **TODO:** confirmar si el cliente final puede crear cuenta o reserva como invitado (afecta el paso de confirmación).
- **TODO:** definir manejo de `booking_mode` del tenant (¿reserva directa, lista de espera, ambos?).

---

## 11. Convenciones de código

- **TypeScript estricto.** No `any` salvo justificación documentada en comentario.
- **Nombres de archivo:** kebab-case (`appointment-card.tsx`).
- **Nombres de componente:** PascalCase.
- **Funciones y variables:** camelCase.
- **Tablas y columnas en DB:** snake_case (ya establecido por el schema).
- **Imports:** absolutos desde `@/` cuando aplique. Agrupar por: externos → internos → tipos.
- **Server Actions:** archivo dedicado, primera línea `"use server"`, nombre del archivo en kebab-case y sufijo `.actions.ts` (**TODO:** confirmar convención).
- **TODO:** confirmar estructura de carpetas dentro de `src/` (¿feature-based, por tipo, mixto?). Hasta tener confirmación, asumir:
  ```
  src/
    app/                    # rutas (App Router)
    components/
      ui/                   # shadcn primitives (no editar a la ligera)
      [feature]/            # componentes de feature
    lib/
      supabase/             # cliente, types, helpers
      utils.ts              # cn() y similares
    hooks/
    types/
  ```

### Linter / formatter
- **TODO:** documentar config exacta (ESLint + Prettier asumido).

### Tests
- **TODO:** definir estrategia. Hasta hoy parece no haber tests. Si se introducen, recomendado: Vitest para unit, Playwright para e2e críticos (flujo de reserva).

### i18n
- Producto en **español de México**.
- **TODO:** decidir si se prepara para i18n desde ahora (estructura con `next-intl` o similar) o se difiere.

---

## 12. Accesibilidad

- Apuntar a **WCAG AA** como mínimo.
- Contraste alto (ya garantizado por la regla de paletas).
- Focus visible en todos los elementos interactivos (no eliminar `outline` sin reemplazo).
- Navegación completa por teclado en el flujo de reserva y dashboard.
- `aria-label` en botones que solo muestran icono.
- **TODO:** definir si se hace audit con axe / Lighthouse en CI.

---

## 13. Integraciones

| Área | Estado | Notas |
|---|---|---|
| Auth | Supabase Auth | **TODO:** confirmar métodos habilitados (email+password, magic link, OAuth). |
| Pagos | **TODO** | El producto registra `income_records` manualmente. ¿Se integrará Stripe / Mercado Pago / Conekta? Hoy parece ser registro manual del cobro hecho en sitio. |
| WhatsApp | Existe (`whatsapp_reminders`, `reminder_logs`) | **TODO:** documentar el proveedor (¿Twilio, WhatsApp Cloud API directa, otro?) y dónde vive el código que envía los mensajes. |
| Email | Implícito en `reminder_logs` | **TODO:** confirmar proveedor (Resend, SendGrid, SMTP via Supabase). |
| Calendario externo | No declarado | **TODO:** evaluar Google Calendar sync para dueños/empleados. |

---

## 14. Comandos del proyecto

**TODO:** copiar aquí los scripts reales del `package.json`. Estructura esperada:

```bash
# Desarrollo
pnpm dev            # arranca Next en local

# Build / producción
pnpm build
pnpm start

# Tipos de Supabase
# (comando para regenerar types.ts contra el proyecto remoto)

# Lint / format
pnpm lint
pnpm format
```

---

## 15. Anti-patrones (lo que el agente NO debe hacer)

- ❌ Usar sintaxis de Tailwind v3 (`tailwind.config.js`, `theme()`, etc.).
- ❌ Asumir patrones de Next.js 13/14/15 sin verificar contra `node_modules/next/dist/docs/`.
- ❌ Crear tablas o columnas nuevas sin pedir confirmación.
- ❌ Inventar campos del schema; siempre validar contra `src/lib/supabase/types.ts`.
- ❌ Introducir librerías nuevas (Framer Motion, Zod, react-hook-form, otra librería de iconos, otro toast) sin discutirlo primero.
- ❌ Diseñar interfaces saturadas, con muchos colores, o con estética de plantilla.
- ❌ Usar colores fuera de los temas definidos.
- ❌ Romper la estructura base (sidebar + header + cards en grid).
- ❌ Usar `any` en TypeScript.
- ❌ Escribir código que asuma tenant único: **siempre** considerar el aislamiento por `tenant_id`.
- ❌ Listar datos sin contemplar los estados loading / empty / error.
- ❌ Eliminar `outline` de focus sin proporcionar un reemplazo accesible.

---

## 16. Pendientes de definir (resumen de TODOs)

Esta lista se mantiene actualizada conforme se resuelvan puntos. Mover a las secciones correspondientes al cerrarlos.

- [ ] Convención exacta de Server Actions vs Route Handlers.
- [ ] ¿RLS está activo? Documentar políticas o el modelo manual de filtrado por `tenant_id`.
- [ ] Hosting confirmado (¿Vercel?).
- [ ] Rol exacto de `/dashboard`, `/superadmin`, `/[slug]`, `/pantalla/[slug]`.
- [ ] Rol del empleado (`staff`): ¿tiene login propio en `profiles` o no?
- [ ] Cliente final: ¿cuenta o invitado?
- [ ] Mecanismo de identificación de tenant en cada request.
- [ ] Lista canónica de `module_key` válidos en `tenant_modules`.
- [ ] Decisión sobre librería de formularios (mantener nativo vs introducir react-hook-form).
- [ ] Decisión sobre Zod (recomendado: introducir para Server Actions con input).
- [ ] Mecanismo de switch de temas en Tailwind v4 (`data-theme` recomendado).
- [ ] Tokens exactos de `border-radius` y `shadow`.
- [ ] Familia tipográfica y escala de tamaños.
- [ ] Patrón canónico Dialog vs Drawer.
- [ ] Booking mode: comportamiento por valor.
- [ ] Estructura real de carpetas en `src/`.
- [ ] Convención de naming para Server Actions.
- [ ] Config de ESLint / Prettier.
- [ ] Estrategia de testing.
- [ ] Decisión de i18n.
- [ ] Audit de accesibilidad en CI.
- [ ] Métodos de auth habilitados en Supabase.
- [ ] Estrategia de pagos (manual vs pasarela).
- [ ] Proveedor de WhatsApp y ubicación del código de envío.
- [ ] Proveedor de email.
- [ ] Sync con calendario externo.
- [ ] Scripts reales del `package.json`.

---

## 17. Objetivo final

Cada módulo generado debe parecer parte de **un producto real, premium y consistente** — una plataforma tecnológica de alto nivel utilizada por negocios exclusivos. Si una decisión te aleja de esa sensación, es la decisión equivocada.
