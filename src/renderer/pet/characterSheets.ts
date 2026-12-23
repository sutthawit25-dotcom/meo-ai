import { Rectangle, Texture } from 'pixi.js';
import type { CharacterBundle } from '@shared/character';

async function loadImage(src: string): Promise<HTMLImageElement> {
  const img = new Image();
  img.src = src;
  await img.decode();
  return img;
}

function nearest(img: HTMLImageElement): Texture {
  const texture = Texture.from(img);
  texture.source.scaleMode = 'nearest';
  return texture;
}

interface Sheet { frames: Texture[]; alpha: Uint8Array; sheetWidth: number; /** Empty rows under the character, per frame. */ lift: number[] }

interface Mask { width: number; height: number; alpha: Uint8Array }

/** GPU textures and alpha masks for one character. */
export class CharacterSheets {
  private constructor(
    private readonly bundle: CharacterBundle,
    private readonly sheets: Map<string, Sheet>,
    readonly fx: Map<string, Texture>,
    /** By id, or id/view for the other sides. */
    readonly accessories: Map<string, Texture>,
    readonly foods: Map<string, Texture>,
    private readonly outfitMasks: Map<string, Mask>,
  ) {}

  static async load(bundle: CharacterBundle): Promise<CharacterSheets> {
    const { manifest, images } = bundle;
    const { width: fw, height: fh } = manifest.frame;
    const sheets = new Map<string, Sheet>();
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('2D canvas unavailable');
    // Fetch everything at once: over the network, one after another takes many seconds.
    const load = async (key: string, src: string) => [key, await loadImage(src)] as const;
    const [sheetImages, fxImages, outfitImages, foodImages] = await Promise.all([
      Promise.all(Object.values(manifest.animations).map((a) => load(a.sheet, images[a.sheet]!))),
      Promise.all(Object.entries(manifest.fx).map(([name, f]) => load(name, images[f.file]!))),
      Promise.all(bundle.accessories.flatMap(({ def, image, views }) => [load(def.id, image), ...Object.entries(views).map(([view, src]) => load(`${def.id}/${view}`, src))])),
      Promise.all(Object.entries(bundle.foods).map(([id, { bowl }]) => load(id, bowl))),
    ]);
    const bySheet = new Map(sheetImages);
    for (const [name, a] of Object.entries(manifest.animations)) {
      const img = bySheet.get(a.sheet)!;
      if (img.width !== fw * a.frames || img.height !== fh) {
        throw new Error(`${a.sheet} is ${img.width}x${img.height}, expected ${fw * a.frames}x${fh}`);
      }
      canvas.width = img.width;
      canvas.height = fh;
      ctx.drawImage(img, 0, 0);
      const rgba = ctx.getImageData(0, 0, img.width, fh).data;
      const alpha = new Uint8Array(img.width * fh);
      for (let i = 0; i < alpha.length; i++) alpha[i] = rgba[i * 4 + 3]! > 40 ? 1 : 0;
      const base = nearest(img);
      const lift: number[] = [];
      for (let f = 0; f < a.frames; f++) {
        let y = fh - 1;
        while (y > 0 && !alpha.subarray(y * img.width + f * fw, y * img.width + (f + 1) * fw).includes(1)) y--;
        lift.push(Math.max(0, manifest.origin.y - 1 - y));
      }
      sheets.set(name, {
        frames: Array.from({ length: a.frames }, (_, i) => new Texture({ source: base.source, frame: new Rectangle(i * fw, 0, fw, fh) })),
        alpha, sheetWidth: img.width, lift,
      });
    }
    const outfitMasks = new Map(outfitImages.map(([key, img]): [string, Mask] => {
      canvas.width = img.width;
      canvas.height = img.height;
      ctx.drawImage(img, 0, 0);
      const rgba = ctx.getImageData(0, 0, img.width, img.height).data;
      return [key, { width: img.width, height: img.height, alpha: Uint8Array.from({ length: img.width * img.height }, (_, i) => (rgba[i * 4 + 3]! > 40 ? 1 : 0)) }];
    }));
    const textures = (list: (readonly [string, HTMLImageElement])[]) => new Map(list.map(([key, img]) => [key, nearest(img)]));
    const fx = textures(fxImages);
    const accessories = textures(outfitImages);
    return new CharacterSheets(bundle, sheets, fx, accessories, textures(foodImages), outfitMasks);
  }

  texture(animation: string, frame: number): Texture { return this.sheets.get(animation)!.frames[frame]!; }
  lift(animation: string, frame: number): number { return this.sheets.get(animation)!.lift[frame]!; }

  /** Is there a pixel of this hat or collar within `radius`? (x, y) are pixels of its own picture. */
  worn(key: string, x: number, y: number, radius: number): boolean {
    const m = this.outfitMasks.get(key);
    if (!m) return false;
    for (let yy = Math.floor(y - radius); yy <= y + radius; yy++) {
      for (let xx = Math.floor(x - radius); xx <= x + radius; xx++) if (xx >= 0 && yy >= 0 && xx < m.width && yy < m.height && m.alpha[yy * m.width + xx]) return true;
    }
    return false;
  }

  /** Is there a character pixel within `radius` sprite pixels of (x, y)? */
  solid(animation: string, frame: number, x: number, y: number, radius: number): boolean {
    const { width, height } = this.bundle.manifest.frame;
    const sheet = this.sheets.get(animation)!;
    for (let yy = Math.floor(y - radius); yy <= y + radius; yy++) {
      for (let xx = Math.floor(x - radius); xx <= x + radius; xx++) {
        if (xx >= 0 && yy >= 0 && xx < width && yy < height && sheet.alpha[yy * sheet.sheetWidth + frame * width + xx]) return true;
      }
    }
    return false;
  }
}
