export const SEGMENT_WIDTH = 12 as const;
export const SEGMENT_LENGTH = 12 as const;
export const SEGMENT_HEIGHT = 5 as const;
export const CORRIDOR_WIDTH = 6 as const;
export const BOOTHS_PER_SEGMENT = 4 as const;
export const MAX_EXHIBITION_SLOTS = 32 as const;

export const PEDESTAL_HEIGHT = 1.0 as const;
export const NORMALIZED_MODEL_SIZE = 0.9 as const;
export const STANDING_EYE_HEIGHT = 1.6 as const;
export const SITTING_EYE_HEIGHT = 1.18 as const;

export const MAX_MODEL_BYTES = 8 * 1024 * 1024;
export const MAX_MODEL_TRIS = 80_000 as const;
export const MAX_POSTER_BYTES = 3 * 1024 * 1024;

export const STORAGE_BUCKET = 'exhibition-assets' as const;

export const MUSEUM_LAYOUT_URL =
  '/models/architecture/museum_layout_c.glb' as const;

export const HERO_MODEL_URL = '/models/hero/hero_joseph_plateau.glb' as const;

export const FOOTPRINT_MARKER_URL =
  '/models/props/footprint_marker.glb' as const;

export const KIOSK_MAP_TEXTURE_URLS = {
  frameA: '/textures/kiosk/kiosk_map_frame_a.png',
  frameB: '/textures/kiosk/kiosk_map_frame_b.png',
  emissive: '/textures/kiosk/kiosk_map_emissive.png',
} as const;

export const AVATAR_MODEL_URLS = {
  terracotta: '/models/avatars/avatar_01_terracotta.glb',
  sage: '/models/avatars/avatar_02_sage.glb',
  charcoal: '/models/avatars/avatar_03_charcoal.glb',
} as const;

export const AVATAR_CLIPS = ['Idle', 'Walk', 'Sitting'] as const;
export const AVATAR_SEAT_HEIGHT_M = 0.45 as const;

export const LAYOUT_C_SPAWN = {
  position: [0, STANDING_EYE_HEIGHT, -18] as const,
  yaw: Math.PI,
} as const;

export const BLENDER_NODE_NAMES = {
  slotModels: [
    'Slot_Model_01',
    'Slot_Model_02',
    'Slot_Model_03',
    'Slot_Model_04',
  ],
  slotPosters: [
    'Slot_Poster_01',
    'Slot_Poster_02',
    'Slot_Poster_03',
    'Slot_Poster_04',
  ],
  seatPrefix: 'Seat_',
  waypointPrefix: 'Waypoint_',
  navFloor: 'Nav_Floor',
  colliderWall: 'Collider_Wall',
} as const;
