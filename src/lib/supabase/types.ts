export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type BusinessType    = 'barberia' | 'manicure' | 'estetica' | 'salon' | 'clinica' | 'otro'
export type ModuleKey       = 'agenda' | 'whatsapp' | 'ingresos' | 'turnos' | 'catalogo' | 'analytics' | 'ausencias' | 'recordatorios' | 'pantalla'
export type UserRole        = 'superadmin' | 'tenant_admin'
export type AppointmentStatus = 'pendiente' | 'confirmada' | 'completada' | 'cancelada'
export type QueueStatus     = 'esperando' | 'en_atencion' | 'completado' | 'cancelado'
export type PaymentMethod   = 'efectivo' | 'transferencia' | 'tarjeta'
export type BookingMode     = 'auto' | 'manual'
export type AppointmentSource = 'dashboard' | 'public'
export type TenantImageKind = 'hero' | 'experience'

export type StaffRow = {
  id:         string
  tenant_id:  string
  full_name:  string
  phone:      string | null
  email:      string | null
  speciality: string | null
  is_active:  boolean
  created_at: string
}

// 0=Dom 1=Lun 2=Mar 3=Mie 4=Jue 5=Vie 6=Sab
export type DayOfWeek = 0 | 1 | 2 | 3 | 4 | 5 | 6

export type StaffSchedule = {
  id:          string
  staff_id:    string
  day_of_week: DayOfWeek
  start_time:  string        // HH:MM
  end_time:    string        // HH:MM
  is_working:  boolean
  break_start: string | null // HH:MM — inicio del descanso
  break_end:   string | null // HH:MM — fin del descanso
}

export type Database = {
  public: {
    Tables: {
      tenants: {
        Row: {
          id: string; name: string; business_type: BusinessType
          phone: string | null; email: string | null; logo_url: string | null
          brand_color: string; is_active: boolean; created_at: string
          slug: string | null; booking_mode: BookingMode
          public_page_enabled: boolean; description: string | null
          address: string | null
          hero_image_url: string | null
          instagram_url: string | null
          tiktok_url: string | null
          facebook_url: string | null
          whatsapp_number: string | null
        }
        Insert: {
          id?: string; name: string; business_type: BusinessType
          phone?: string | null; email?: string | null; logo_url?: string | null
          brand_color?: string; is_active?: boolean; created_at?: string
          slug?: string | null; booking_mode?: BookingMode
          public_page_enabled?: boolean; description?: string | null
          address?: string | null
          hero_image_url?: string | null
          instagram_url?: string | null
          tiktok_url?: string | null
          facebook_url?: string | null
          whatsapp_number?: string | null
        }
        Update: Partial<Database['public']['Tables']['tenants']['Insert']>
        Relationships: []
      }
      tenant_modules: {
        Row:    { id: string; tenant_id: string; module_key: ModuleKey; is_active: boolean }
        Insert: { id?: string; tenant_id: string; module_key: ModuleKey; is_active?: boolean }
        Update: Partial<Database['public']['Tables']['tenant_modules']['Insert']>
        Relationships: []
      }
      tenant_images: {
        Row: {
          id: string; tenant_id: string
          kind: TenantImageKind; position: number
          image_url: string; created_at: string
        }
        Insert: {
          id?: string; tenant_id: string
          kind: TenantImageKind; position?: number
          image_url: string; created_at?: string
        }
        Update: Partial<Database['public']['Tables']['tenant_images']['Insert']>
        Relationships: []
      }
      push_subscriptions: {
        Row: {
          id: string; user_id: string; tenant_id: string | null
          endpoint: string; p256dh: string; auth: string
          user_agent: string | null; created_at: string
        }
        Insert: {
          id?: string; user_id: string; tenant_id?: string | null
          endpoint: string; p256dh: string; auth: string
          user_agent?: string | null; created_at?: string
        }
        Update: Partial<Database['public']['Tables']['push_subscriptions']['Insert']>
        Relationships: []
      }
      tenant_closures: {
        Row: {
          id: string; tenant_id: string
          date_from: string; date_to: string  // ISO date "YYYY-MM-DD"
          label: string | null; created_at: string
        }
        Insert: {
          id?: string; tenant_id: string
          date_from: string; date_to: string
          label?: string | null; created_at?: string
        }
        Update: Partial<Database['public']['Tables']['tenant_closures']['Insert']>
        Relationships: []
      }
      profiles: {
        Row:    { id: string; tenant_id: string | null; role: UserRole; full_name: string | null; phone: string | null }
        Insert: { id: string; tenant_id?: string | null; role: UserRole; full_name?: string | null; phone?: string | null }
        Update: Partial<Database['public']['Tables']['profiles']['Insert']>
        Relationships: []
      }
      services: {
        Row: {
          id: string; tenant_id: string; name: string; description: string | null
          duration_minutes: number; price: number; is_active: boolean; created_at: string
        }
        Insert: {
          id?: string; tenant_id: string; name: string; description?: string | null
          duration_minutes?: number; price: number; is_active?: boolean; created_at?: string
        }
        Update: Partial<Database['public']['Tables']['services']['Insert']>
        Relationships: []
      }
      customers: {
        Row: {
          id: string; tenant_id: string; full_name: string
          phone: string | null; email: string | null; notes: string | null; created_at: string
        }
        Insert: {
          id?: string; tenant_id: string; full_name: string
          phone?: string | null; email?: string | null; notes?: string | null; created_at?: string
        }
        Update: Partial<Database['public']['Tables']['customers']['Insert']>
        Relationships: []
      }
      appointments: {
        Row: {
          id: string; tenant_id: string; customer_id: string | null; service_id: string | null
          staff_id: string | null; scheduled_at: string; status: AppointmentStatus
          notes: string | null; reminder_sent: boolean; created_at: string; source: AppointmentSource
          group_booking_id: string | null
        }
        Insert: {
          id?: string; tenant_id: string; customer_id?: string | null; service_id?: string | null
          staff_id?: string | null; scheduled_at: string; status?: AppointmentStatus
          notes?: string | null; reminder_sent?: boolean; created_at?: string; source?: AppointmentSource
          group_booking_id?: string | null
        }
        Update: Partial<Database['public']['Tables']['appointments']['Insert']>
        Relationships: []
      }
      staff: {
        Row:    StaffRow
        Insert: { id?: string; tenant_id: string; full_name: string; phone?: string | null; email?: string | null; speciality?: string | null; is_active?: boolean; created_at?: string }
        Update: Partial<Database['public']['Tables']['staff']['Insert']>
        Relationships: []
      }
      staff_services: {
        Row:    { staff_id: string; service_id: string }
        Insert: { staff_id: string; service_id: string }
        Update: { staff_id?: string; service_id?: string }
        Relationships: []
      }
      queue_entries: {
        Row: {
          id: string; tenant_id: string; customer_name: string; phone: string | null
          service_id: string | null; position: number; status: QueueStatus; arrived_at: string
        }
        Insert: {
          id?: string; tenant_id: string; customer_name: string; phone?: string | null
          service_id?: string | null; position: number; status?: QueueStatus; arrived_at?: string
        }
        Update: Partial<Database['public']['Tables']['queue_entries']['Insert']>
        Relationships: []
      }
      income_records: {
        Row: {
          id: string; tenant_id: string; appointment_id: string | null; service_id: string | null
          customer_id: string | null; amount: number; payment_method: PaymentMethod
          recorded_at: string; notes: string | null
        }
        Insert: {
          id?: string; tenant_id: string; appointment_id?: string | null; service_id?: string | null
          customer_id?: string | null; amount: number; payment_method?: PaymentMethod
          recorded_at?: string; notes?: string | null
        }
        Update: Partial<Database['public']['Tables']['income_records']['Insert']>
        Relationships: []
      }
      whatsapp_reminders: {
        Row: {
          id: string; tenant_id: string; appointment_id: string | null
          phone: string; message: string; sent_at: string; status: string
        }
        Insert: {
          id?: string; tenant_id: string; appointment_id?: string | null
          phone: string; message: string; sent_at?: string; status?: string
        }
        Update: Partial<Database['public']['Tables']['whatsapp_reminders']['Insert']>
        Relationships: []
      }
      staff_schedules: {
        Row: {
          id: string; staff_id: string; day_of_week: number
          start_time: string; end_time: string; is_working: boolean
          break_start: string | null; break_end: string | null
        }
        Insert: {
          id?: string; staff_id: string; day_of_week: number
          start_time?: string; end_time?: string; is_working?: boolean
          break_start?: string | null; break_end?: string | null
        }
        Update: Partial<Database['public']['Tables']['staff_schedules']['Insert']>
        Relationships: []
      }
      staff_absences: {
        Row: {
          id: string; staff_id: string; tenant_id: string
          date_start: string; date_end: string; type: string
          reason: string | null; created_at: string
        }
        Insert: {
          id?: string; staff_id: string; tenant_id: string
          date_start: string; date_end: string; type?: string
          reason?: string | null; created_at?: string
        }
        Update: Partial<Database['public']['Tables']['staff_absences']['Insert']>
        Relationships: []
      }
      reminder_configs: {
        Row: {
          id: string; tenant_id: string; is_active: boolean
          hours_before: number; channel: string; subject: string
          message: string; updated_at: string
        }
        Insert: {
          id?: string; tenant_id: string; is_active?: boolean
          hours_before?: number; channel?: string; subject?: string
          message?: string; updated_at?: string
        }
        Update: Partial<Database['public']['Tables']['reminder_configs']['Insert']>
        Relationships: []
      }
      reminder_logs: {
        Row: {
          id: string; tenant_id: string; appointment_id: string | null
          channel: string; recipient: string; status: string; sent_at: string
        }
        Insert: {
          id?: string; tenant_id: string; appointment_id?: string | null
          channel: string; recipient: string; status?: string; sent_at?: string
        }
        Update: Partial<Database['public']['Tables']['reminder_logs']['Insert']>
        Relationships: []
      }
    }
    Views: { [_ in never]: never }
    Functions: {
      get_my_tenant_id: { Args: Record<never, never>; Returns: string }
      is_superadmin:    { Args: Record<never, never>; Returns: boolean }
    }
    Enums: { [_ in never]: never }
    CompositeTypes: { [_ in never]: never }
  }
}
