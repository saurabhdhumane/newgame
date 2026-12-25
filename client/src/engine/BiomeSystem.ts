import * as THREE from 'three';

export type BiomeId = 'alpine' | 'forest' | 'farmland' | 'desert' | 'city' | 'coastal';

export interface BiomeDef {
  id: BiomeId;
  name: string;
  start: number;
  end: number;
  groundColor: number;
  slopeColor: number;
  peakColor: number;
}

/** Diverse geographical regions along the 6.0 km Mountain Express corridor. */
export const BIOME_DEFS: BiomeDef[] = [
  { id: 'alpine', name: 'Alpine Countryside', start: -300, end: 1250, groundColor: 0x4d6b3b, slopeColor: 0x6b7069, peakColor: 0xe4ebf0 },
  { id: 'forest', name: 'Evergreen Forest & Lake', start: 1250, end: 2250, groundColor: 0x3b5932, slopeColor: 0x5d645c, peakColor: 0xdce4ea },
  { id: 'farmland', name: 'Golden Valley Plains', start: 2250, end: 3350, groundColor: 0x6a7d3a, slopeColor: 0x80785d, peakColor: 0xdcd7cb },
  { id: 'desert', name: 'Red Mesa Desert', start: 3350, end: 4550, groundColor: 0xb08956, slopeColor: 0x996140, peakColor: 0xc29368 },
  { id: 'city', name: 'Highland Metropolis', start: 4550, end: 5350, groundColor: 0x52575e, slopeColor: 0x63686f, peakColor: 0x8b9299 },
  { id: 'coastal', name: 'Azure Finish Coast', start: 5350, end: 6400, groundColor: 0xc4b082, slopeColor: 0x667d4f, peakColor: 0xd9e1e6 },
];

export function getBiomeAt(s: number): BiomeDef {
  for (const b of BIOME_DEFS) {
    if (s >= b.start && s < b.end) return b;
  }
  return s < 0 ? BIOME_DEFS[0] : BIOME_DEFS[BIOME_DEFS.length - 1];
}

const tmpA = new THREE.Color();
const tmpB = new THREE.Color();

/** Smoothly blended terrain vertex color across adjacent geographical biomes. */
export function sampleBlendedBiomeColor(s: number, height: number, out = new THREE.Color()): THREE.Color {
  const b = getBiomeAt(s);
  const pickBiomeCol = (def: BiomeDef, h: number, target: THREE.Color) => {
    if (h > 44) return target.setHex(def.peakColor);
    if (h > 14) {
      tmpA.setHex(def.groundColor);
      tmpB.setHex(def.slopeColor);
      return target.copy(tmpA).lerp(tmpB, Math.min(1, (h - 14) / 30));
    }
    return target.setHex(def.groundColor);
  };

  pickBiomeCol(b, height, out);

  // Smooth 140m cross-fade transition at each biome boundary
  const idx = BIOME_DEFS.indexOf(b);
  const blendDist = 140;
  if (idx < BIOME_DEFS.length - 1 && b.end - s < blendDist) {
    const t = 1 - (b.end - s) / blendDist;
    const nextCol = pickBiomeCol(BIOME_DEFS[idx + 1], height, new THREE.Color());
    out.lerp(nextCol, Math.max(0, Math.min(0.5, t * 0.5)));
  } else if (idx > 0 && s - b.start < blendDist) {
    const t = 1 - (s - b.start) / blendDist;
    const prevCol = pickBiomeCol(BIOME_DEFS[idx - 1], height, new THREE.Color());
    out.lerp(prevCol, Math.max(0, Math.min(0.5, t * 0.5)));
  }

  return out;
}
