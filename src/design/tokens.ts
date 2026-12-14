/**
 * Single source of design tokens. The product uses a two-colour system:
 * ink for structure and verified states, signal (amber) for anything that needs
 * attention. Status is never shown by colour alone: every tone has an icon and a label.
 * The same values are declared for CSS in src/index.css (@theme).
 */
export const COLORS = {
  ink: '#0F2A3D',
  signal: '#E8A33D',
  surface: '#FFFFFF',
  page: '#F7F8FA',
} as const

export const MOTION = {
  fast: 150,
  base: 240,
  slow: 300,
} as const

/** Meaning of each tone, used by badges, the mini-map and screen-reader text. */
export const TONE_MEANING = {
  ok: 'Verified or allowed',
  alert: 'Needs attention: held, rejected or discrepant',
  neutral: 'Pending or not evaluated',
} as const
