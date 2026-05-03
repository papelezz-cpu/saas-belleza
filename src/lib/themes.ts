export type Theme = 'barbershop' | 'beauty' | 'tech'

export const THEMES: Record<Theme, {
  label: string
  description: string
  colors: [string, string, string]
}> = {
  barbershop: {
    label: 'Barbershop Luxury',
    description: 'Negro, dorado y blanco. Para barberias premium.',
    colors: ['#0D0D0D', '#C6A15B', '#FFFFFF'],
  },
  beauty: {
    label: 'Beauty Salon',
    description: 'Beige calido, rosa suave y elegante.',
    colors: ['#F5EDE6', '#C9968A', '#2B2B2B'],
  },
  tech: {
    label: 'Tech Minimal',
    description: 'Blanco limpio, azul indigo. Moderno y neutro.',
    colors: ['#FFFFFF', '#4F46E5', '#09090B'],
  },
}

export const DEFAULT_THEME: Theme = 'barbershop'
