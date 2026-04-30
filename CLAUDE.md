@AGENTS.md

## 🎨 UI & Design — Reglas obligatorias

Cada vez que crees o modifiques componentes de UI, debes seguir estas reglas sin 
excepción. Nunca entregues diseño "placeholder" o minimalista sin terminar.

### Estilo visual objetivo
- Apariencia: SaaS moderno de producción (referencia: Linear, Vercel Dashboard, Supabase UI)
- Tema: oscuro por defecto (bg-background de shadcn, slate-900/zinc-950)
- Acento principal: violet-500 / violet-600
- Tipografía: jerarquía clara — títulos grandes y bold, subtítulos en muted-foreground
- Densidad: espaciado generoso, nunca comprimido

### Tailwind CSS 4 — Patrones obligatorios

Contenedores y cards:
  rounded-2xl border border-white/10 bg-white/5 backdrop-blur-sm shadow-xl

Botones primarios:
  bg-violet-600 hover:bg-violet-500 text-white shadow-lg shadow-violet-500/20 transition-all duration-200

Inputs:
  bg-white/5 border-white/10 focus:border-violet-500 focus:ring-1 focus:ring-violet-500/50 transition

Badges de estado:
  bg-emerald-500/10 text-emerald-400 border border-emerald-500/20   → activo
  bg-red-500/10 text-red-400 border border-red-500/20               → error
  bg-amber-500/10 text-amber-400 border border-amber-500/20         → pendiente

### shadcn/ui — Uso correcto
- Usa siempre los componentes base: Button, Card, Input, Badge, Table, Dialog, Select
- Extiéndelos con className usando cn() — nunca sobreescribas el componente base
- Tablas: hover en filas con hover:bg-white/5 transition
- Formularios: Label + Input + mensaje de error en text-xs text-red-400

### Lucide React — Uso obligatorio
- Todo botón de acción debe tener un ícono: Plus, Pencil, Trash2, Search, etc.
- Íconos en inputs de búsqueda posicionados con absolute left-3 top-1/2 -translate-y-1/2
- Tamaño: size={16} en botones, size={20} en headers

### Animaciones (tw-animate-css)
- Cards y listas: animate-fade-in con animation-delay escalonado
- Modales: animate-slide-in-from-bottom
- Notificaciones: delegar a Sonner
- Nunca animes filas de tabla

### Patrones de layout

Page header estándar:
  <div className="flex items-center justify-between mb-8">
    <div>
      <h1 className="text-2xl font-bold tracking-tight">Título</h1>
      <p className="text-muted-foreground text-sm mt-1">Descripción</p>
    </div>
    <Button className="gap-2"><Plus size={16} /> Agregar</Button>
  </div>

Stats/KPI cards:
  <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
    <Card className="p-5 rounded-2xl border-white/10 bg-white/5">
      <p className="text-xs text-muted-foreground uppercase tracking-wider">Label</p>
      <p className="text-3xl font-bold mt-1">1,234</p>
      <p className="text-xs text-emerald-400 mt-1">↑ 12% este mes</p>
    </Card>
  </div>

Empty state:
  <div className="flex flex-col items-center justify-center py-20 text-center">
    <div className="p-4 rounded-2xl bg-white/5 mb-4">
      <IconName className="text-muted-foreground" size={32} />
    </div>
    <p className="font-medium">Sin resultados</p>
    <p className="text-sm text-muted-foreground mt-1">Descripción de qué hacer</p>
  </div>

### Lo que NUNCA debes hacer
- Botones sin estilos o con solo variant="outline" sin customizar
- Fondos blancos lisos (bg-white) en páginas completas
- Texto sin jerarquía visual (todo el mismo tamaño y peso)
- Cards sin borde, sombra ni profundidad visual
- Formularios sin labels ni feedback de error
- Tablas sin hover states ni separación entre filas
- Páginas sin empty state cuando la lista puede estar vacía
