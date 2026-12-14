export const ROLE_ROUTES = {
  mahasiswa: '/mahasiswa',
  staf: '/staf',
  'kepala-seksi': '/kepala-seksi',
  'kepala-kantor': '/kepala-kantor',
  'wakil-dekan': '/wakil-dekan',
  'wakil-dekan-2': '/wakil-dekan-2',
  dekan: '/dekan',
}

export const ROLE_LABELS = {
  mahasiswa: 'Mahasiswa',
  staf: 'Staf Akademik',
  'kepala-seksi': 'Kepala Seksi Umum & Akademik',
  'kepala-kantor': 'Kepala Kantor',
  'wakil-dekan': 'Wakil Dekan I',
  'wakil-dekan-2': 'Wakil Dekan II',
  dekan: 'Dekan',
}

const DB_ROLES = {
  mahasiswa: 'mahasiswa',
  staf: 'staf',
  kasi: 'kepala-seksi',
  kakor: 'kepala-kantor',
  wadek1: 'wakil-dekan',
  wadek2: 'wakil-dekan-2',
  dekan: 'dekan',
}

export const normalizeRole = (role) => DB_ROLES[role] || null

export const homeRouteFor = (user) => (user ? ROLE_ROUTES[normalizeRole(user.role)] || '/' : '/')
