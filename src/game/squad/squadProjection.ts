// Pinhole camera fixed behind the squad and centred on the road. Only rendering uses this;
// the simulation stays in world metres (x across the road, z along it).
export const SQUAD_VIEWPORT = Object.freeze({ width: 540, height: 960 });
export const SQUAD_CAMERA = Object.freeze({ heightM: 9, backM: 10, focalPx: 589, horizonY: 250, nearM: 1, farM: 100 });

export type ProjectedPoint = Readonly<{ x: number; y: number; scale: number; depth: number }>;

/** Screen position of a world point; scale is pixels per metre at that depth. Null when outside the view. */
export function projectSquadPoint(worldX: number, heightM: number, worldZ: number, squadZ: number): ProjectedPoint | null {
  const depth = worldZ - (squadZ - SQUAD_CAMERA.backM);
  if (depth < SQUAD_CAMERA.nearM || depth > SQUAD_CAMERA.farM) return null;
  const scale = SQUAD_CAMERA.focalPx / depth;
  return {
    x: SQUAD_VIEWPORT.width / 2 + worldX * scale,
    y: SQUAD_CAMERA.horizonY + (SQUAD_CAMERA.heightM - heightM) * scale,
    scale,
    depth,
  };
}

export function pixelsPerMeterAtSquad(): number {
  return SQUAD_CAMERA.focalPx / SQUAD_CAMERA.backM;
}

/** Inverse projection on the squad's depth plane, used for pointer steering. */
export function screenXToWorldX(screenX: number): number {
  return (screenX - SQUAD_VIEWPORT.width / 2) / pixelsPerMeterAtSquad();
}
