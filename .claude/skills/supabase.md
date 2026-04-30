# Skill: supabase

Skill para gestionar la base de datos Supabase de este proyecto directamente desde el terminal, sin necesidad de abrir el SQL Editor del dashboard.

## Cuándo usar esta skill

Úsala cuando el usuario invoque `/supabase` con alguno de estos subcomandos:

- `/supabase migrate [archivo]` — ejecuta uno o todos los archivos SQL en `supabase/`
- `/supabase status` — muestra qué archivos SQL existen y cuáles han sido registrados
- `/supabase new <nombre>` — crea un nuevo archivo de migración con timestamp

---

## Instrucciones de ejecución

### 1. Verificar DATABASE_URL

Antes de cualquier operación, comprueba que `DATABASE_URL` existe en `.env.local`:

```bash
grep -c "DATABASE_URL" .env.local
```

Si no existe, di al usuario:
> Necesito que agregues `DATABASE_URL` a tu `.env.local`. Encuéntrala en:
> **Supabase Dashboard → Project Settings → Database → Connection string → URI (mode: Session)**
> 
> Formato: `DATABASE_URL=postgresql://postgres:[password]@db.[project-ref].supabase.co:5432/postgres`

No continúes hasta que esté configurada.

---

### 2. `/supabase migrate [archivo]`

**Si se especifica un archivo** (`/supabase migrate booking-migration.sql`):
- Busca el archivo en `supabase/`
- Ejecuta el script de abajo con ese archivo

**Si no se especifica archivo**:
- Lista todos los `.sql` en `supabase/`
- Pregunta cuál ejecutar (o si ejecutar todos en orden)

**Script de ejecución** — para cada migración, usa este patrón reemplazando `ARCHIVO` con el nombre del archivo SQL:

```bash
node -e "
const { Client } = require('pg')
const fs   = require('fs')
const path = require('path')
require('dotenv').config({ path: '.env.local' })

const FILE = 'ARCHIVO.sql'
const sql  = fs.readFileSync(path.join('supabase', FILE), 'utf8')

async function run() {
  const client = new Client({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } })
  await client.connect()
  console.log('Conectado a Supabase')
  try {
    await client.query(sql)
    console.log('✓ Migración ejecutada:', FILE)
  } catch (err) {
    console.error('✗ Error:', err.message)
    process.exit(1)
  } finally {
    await client.end()
  }
}
run()
"
```

Ejemplo real:
```bash
node -e "
const { Client } = require('pg')
const fs   = require('fs')
require('dotenv').config({ path: '.env.local' })
const sql = fs.readFileSync('supabase/booking-migration.sql', 'utf8')
async function run() {
  const c = new Client({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } })
  await c.connect()
  try { await c.query(sql); console.log('✓ Listo') }
  catch (e) { console.error('✗', e.message); process.exit(1) }
  finally { await c.end() }
}
run()
"
```

Si `pg` no está instalado: `npm install pg --save-dev`

---

### 3. `/supabase status`

Lista los archivos SQL disponibles en el proyecto:

```bash
ls supabase/*.sql
```

Muestra la lista de forma clara indicando:
- `schema.sql` — esquema principal (normalmente se corre una sola vez al inicio)
- Otros `*.sql` — migraciones adicionales

---

### 4. `/supabase new <nombre>`

Crea un nuevo archivo de migración con timestamp para que queden ordenados cronológicamente:

Reemplaza `NOMBRE` con el nombre descriptivo de la migración:

```bash
node -e "
const fs   = require('fs')
const name = 'NOMBRE'
const ts   = new Date().toISOString().slice(0,10).replace(/-/g,'')
const file = 'supabase/' + ts + '_' + name + '.sql'
fs.writeFileSync(file, '-- Migración: ' + name + '\n-- Fecha: ' + new Date().toLocaleDateString('es-MX') + '\n\n')
console.log('Archivo creado:', file)
"
```

Luego abre el archivo creado para que el usuario lo edite.

---

## Comportamiento esperado

- Siempre confirmar el archivo antes de ejecutarlo mostrando su nombre y ruta
- Si hay error de SQL, mostrar el mensaje exacto de PostgreSQL (facilita el debug)
- Nunca ejecutar `schema.sql` automáticamente — preguntar siempre antes ya que puede afectar datos existentes
- Recordar al usuario que los archivos de migración son idempotentes solo si usan `IF NOT EXISTS` / `IF EXISTS`
