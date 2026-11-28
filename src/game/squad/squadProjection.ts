// Pinhole camera behind the squad. Only rendering uses this;
// the simulation stays in world metres (x across the road, z along it).
// backM/focalPx keep the whole squad (including its rear rows) above the bottom edge; the squad plane sits at y=700.
export const SQUAD_VIEWPORT = Object.freeze({ width: 540, height: 960 });
export const SQUAD_CAMERA = Object.freeze({ heightM: 9, backM: 12, focalPx: 600, horizonY: 250, nearM: 1, farM: 100 });

export type ProjectedPoint = Readonly<{ x: number; y: number; scale: number; depth: number }>;

/**
 * Screen position of a world point; scale is pixels per metre at that depth. Null when outside the view.
 * cameraX lets the camera follow the squad sideways so a wide squad near the road edge stays on screen.
 */
export function projectSquadPoint(worldX: number, heightM: number, worldZ: number, squadZ: number, cameraX = 0): ProjectedPoint | null {
  const depth = worldZ - (squadZ - SQUAD_CAMERA.backM);
  if (depth < SQUAD_CAMERA.nearM || depth > SQUAD_CAMERA.farM) return null;
  const scale = SQUAD_CAMERA.focalPx / depth;
  return {
    x: SQUAD_VIEWPORT.width / 2 + (worldX - cameraX) * scale,
    y: SQUAD_CAMERA.horizonY + (SQUAD_CAMERA.heightM - heightM) * scale,
    scale,
    depth,
  };
}

export function pixelsPerMeterAtSquad(): number {
  return SQUAD_CAMERA.focalPx / SQUAD_CAMERA.backM;
}

/** Inverse projection on the squad's depth plane for a centred camera (pointer drag only uses the scale). */
export function screenXToWorldX(screenX: number): number {
  return (screenX - SQUAD_VIEWPORT.width / 2) / pixelsPerMeterAtSquad();
}
