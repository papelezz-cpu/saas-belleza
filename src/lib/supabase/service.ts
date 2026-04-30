import { createClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/types'

// Cliente con service role key — solo usar en server actions/components
// Nunca exponer al cliente
export function createServiceClient() {
  return createClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
  )
}
