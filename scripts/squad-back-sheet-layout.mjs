/** @typedef {{left:number,top:number,width:number,height:number}} Rect */
/** @typedef {{top:number,bottom:number}} Band */
/** @typedef {{id:string,slug:string,displayName:string,motionStudyPath:string,masterPath:string,
 *   referencePanelPath:string,backSheetPath:string,backgroundTolerance?:number,
 *   bands?:Partial<Record<'run'|'attack'|'reference',Band>>,mergeGapPx?:number}} SquadSheet */

/** Size every generated back-view sheet must have (ChatGPT landscape output). */
export const BACK_SHEET_SIZE = Object.freeze({ width: 1536, height: 1024 });

/** FRONT / SIDE / BACK reference panel at the bottom-left of each 1536x1024 motion study. */
export const REFERENCE_PANEL_RECT = Object.freeze({ left: 0, top: 828, width: 670, height: 196 });

// Equal thirds so the standing reference pose fits at the same scale as the running poses.
export const DEFAULT_BACK_BANDS = Object.freeze({
  run: Object.freeze({ top: 0, bottom: 341 }),
  attack: Object.freeze({ top: 341, bottom: 682 }),
  reference: Object.freeze({ top: 682, bottom: 1024 }),
});

export const BACK_FRAME_COUNTS = Object.freeze({ run: 8, attack: 8, reference: 1 });

/**
 * @param {string} id @param {string} slug @param {string} displayName @param {string} masterFile
 * @param {Pick<SquadSheet, 'backgroundTolerance' | 'bands' | 'mergeGapPx'>} [overrides] per-sheet extraction tuning
 * @returns {SquadSheet}
 */
function squadSheet(id, slug, displayName, masterFile, overrides = {}) {
  return Object.freeze({
    id,
    slug,
    displayName,
    motionStudyPath: `assets/character/reference/${slug}-motion-study.png`,
    masterPath: `assets/character/reference/stellive_sd_masters_512x512/${masterFile}`,
    referencePanelPath: `assets/character/reference/squad/${slug}-reference-panel.png`,
    backSheetPath: `assets/character/reference/squad/${slug}-back-motion.png`,
    ...overrides,
  });
}

/** @type {readonly SquadSheet[]} */
export const SQUAD_SHEETS = Object.freeze([
  // Rin's approved run row leaves only 6px between some poses.
  squadSheet('player-default', 'aokumo-rin', 'Aokumo Rin', '01_aokumo_rin_master.png', { mergeGapPx: 4 }),
  squadSheet('goth-student', 'shizuki-toa', 'Shizuki Toa', '02_shizuki_toa_master.png'),
  squadSheet('cogane-rang', 'cogane-rang', 'Cogane Rang', '07_kogane_rang_master.png'),
  squadSheet('hanayo-hiyori', 'hanayo-hiyori', 'Hanayo Hiyori', '06_hanayo_hiyori_master.png'),
  squadSheet('tokino-mary', 'tokino-mary', 'Tokino Mary', '08_tokino_merry_master.png'),
]);
