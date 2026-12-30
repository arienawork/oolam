export const ASSET_MANIFEST = {
  // Backgrounds
  'bg/sky': './assets/bg/sky.webp',
  'bg/forest': './assets/bg/forest.webp',
  'bg/market': './assets/bg/market.webp',

  // UI
  'ui/wood-board': './assets/ui/wood-board.png',
  'ui/logo': './assets/ui/logo.png',
  'ui/btn-play': './assets/ui/btn-play.png',
  'ui/btn-exit': './assets/ui/btn-exit.png',
  'ui/btn-help': './assets/ui/btn-help.png',
  'ui/btn-continue': './assets/ui/btn-continue.png',
  'ui/btn-check': './assets/ui/btn-check.png',
  'ui/btn-home': './assets/ui/btn-home.png',
  'ui/heart': './assets/ui/heart.png',
  'ui/clock': './assets/ui/clock.png',
  'ui/star': './assets/ui/star.png',
  'ui/checklist': './assets/ui/checklist.png',

  // Player & Props & Chest & Pests
  'sprites/player-idle': './assets/sprites/player-idle.png',
  'sprites/player-walk1': './assets/sprites/player-walk1.png',
  'sprites/player-walk2': './assets/sprites/player-walk2.png',
  'sprites/tree': './assets/sprites/tree.png',
  'sprites/rock': './assets/sprites/rock.png',
  'sprites/signpost': './assets/sprites/signpost.png',
  'sprites/flag': './assets/sprites/flag.png',
  'sprites/chest-closed': './assets/sprites/chest-closed.png',
  'sprites/chest-open': './assets/sprites/chest-open.png',
  'sprites/snail-1': './assets/sprites/snail-1.png',
  'sprites/snail-2': './assets/sprites/snail-2.png',
  'sprites/snail-3': './assets/sprites/snail-3.png',
  'sprites/snail-4': './assets/sprites/snail-4.png',
  'sprites/whitefly-1': './assets/sprites/whitefly-1.png',
  'sprites/whitefly-2': './assets/sprites/whitefly-2.png',

  // Tiles
  'tiles/grass-single': './assets/tiles/grass-single.png',
  'tiles/grass-left': './assets/tiles/grass-left.png',
  'tiles/grass-right': './assets/tiles/grass-right.png',
  'tiles/grass-mid1': './assets/tiles/grass-mid1.png',
  'tiles/grass-mid2': './assets/tiles/grass-mid2.png',
  'tiles/grass-mid3': './assets/tiles/grass-mid3.png',
  'tiles/grass-mid4': './assets/tiles/grass-mid4.png',
  'tiles/dirt-left': './assets/tiles/dirt-left.png',
  'tiles/dirt-right': './assets/tiles/dirt-right.png',
  'tiles/dirt-mid': './assets/tiles/dirt-mid.png',
  'tiles/water-1': './assets/tiles/water-1.png',
  'tiles/water-2': './assets/tiles/water-2.png',

  // Collectibles (color + outline)
  'items/water': './assets/sprites/items/water.png',
  'items/water-outline': './assets/sprites/items/water-outline.png',
  'items/pot': './assets/sprites/items/pot.png',
  'items/pot-outline': './assets/sprites/items/pot-outline.png',
  'items/fire': './assets/sprites/items/fire.png',
  'items/fire-outline': './assets/sprites/items/fire-outline.png',
  'items/pan': './assets/sprites/items/pan.png',
  'items/pan-outline': './assets/sprites/items/pan-outline.png',
  'items/oil': './assets/sprites/items/oil.png',
  'items/oil-outline': './assets/sprites/items/oil-outline.png',
  'items/ladle': './assets/sprites/items/ladle.png',
  'items/ladle-outline': './assets/sprites/items/ladle-outline.png',
  'items/blender': './assets/sprites/items/blender.png',
  'items/blender-outline': './assets/sprites/items/blender-outline.png',
  'items/star_anise': './assets/sprites/items/star_anise.png',
  'items/star_anise-outline': './assets/sprites/items/star_anise-outline.png',
  'items/pestle_and_mortar': './assets/sprites/items/pestle_and_mortar.png',
  'items/pestle_and_mortar-outline': './assets/sprites/items/pestle_and_mortar-outline.png',

  // Plant photos
  'plants/sabah_snake_grass': './assets/plants/sabah_snake_grass.png',
  'plants/winged_bean': './assets/plants/winged_bean.png',
  'plants/brazilian_spinach': './assets/plants/brazilian_spinach.png',
  'plants/vietnamese_coriander': './assets/plants/vietnamese_coriander.png',
  'plants/kings_salad': './assets/plants/kings_salad.png',
} as const;

export type AssetKey = keyof typeof ASSET_MANIFEST;

export class AssetStore {
  private images = new Map<AssetKey, HTMLImageElement>();

  async loadAll(onProgress?: (loaded: number, total: number) => void): Promise<void> {
    const entries = Object.entries(ASSET_MANIFEST) as [AssetKey, string][];
    let loaded = 0;
    const total = entries.length;

    await Promise.all(
      entries.map(
        ([key, src]) =>
          new Promise<void>((resolve, reject) => {
            const img = new Image();
            img.onload = () => {
              this.images.set(key, img);
              loaded++;
              onProgress?.(loaded, total);
              resolve();
            };
            img.onerror = () => reject(new Error(`Failed to load asset: ${src}`));
            img.src = src;
          })
      )
    );
  }

  get(key: AssetKey): HTMLImageElement {
    const img = this.images.get(key);
    if (!img) throw new Error(`Asset not loaded: ${key}`);
    return img;
  }
}
