export type MenuMode = 'simple' | 'full';

/** Sales after which a shop has outgrown the three-tab menu. */
export const FULL_MENU_AFTER_SALES = 20;

/**
 * The owner's choice wins on every device. With none made, a busy shop gets the
 * full menu, and a new shop follows what this device picked (simple if nothing).
 */
export function menuModeFor(shopChoice: MenuMode | undefined, saleCount: number, deviceChoice: MenuMode): MenuMode {
  if (shopChoice) return shopChoice;
  return saleCount >= FULL_MENU_AFTER_SALES ? 'full' : deviceChoice;
}
