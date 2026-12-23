import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { accessorySchema, characterManifestSchema, type CharacterBundle, type CharacterInfo } from '@shared/character';
import { FOOD_IDS, foodFiles } from '@shared/foods';

const dataUrl = (file: string): string => `data:image/png;base64,${readFileSync(file).toString('base64')}`;
const json = (file: string): unknown => JSON.parse(readFileSync(file, 'utf8'));

function loadAccessories(root: string): CharacterBundle['accessories'] {
  const found: CharacterBundle['accessories'] = [];
  let entries: string[] = [];
  try {
    entries = readdirSync(root, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name);
  } catch {
    return found; // the folder is optional
  }
  for (const name of entries) {
    try {
      const def = accessorySchema.parse(json(join(root, name, 'accessory.json')));
      const views = Object.fromEntries(Object.entries(def.views).map(([view, { image }]) => [view, dataUrl(join(root, name, image))]));
      found.push({ def, image: dataUrl(join(root, name, def.image)), views });
    } catch (error) {
      console.warn(`[assets] skipped accessory "${name}":`, error);
    }
  }
  return found.sort((a, b) => a.def.order - b.def.order);
}

/** Every folder in assets/characters with a valid manifest, in picker order. */
export function listCharacters(assetsRoot: string): CharacterInfo[] {
  const root = join(assetsRoot, 'characters');
  const found: (CharacterInfo & { order: number })[] = [];
  for (const entry of readdirSync(root, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    try {
      const m = characterManifestSchema.parse(json(join(root, entry.name, 'manifest.json')));
      if (m.id !== entry.name) throw new Error(`id "${m.id}" must match the folder name`);
      found.push({ id: m.id, name: m.name, order: m.order, icon: dataUrl(join(root, entry.name, m.icon)) });
    } catch (error) {
      console.warn(`[assets] skipped character "${entry.name}":`, error);
    }
  }
  return found.sort((a, b) => a.order - b.order).map(({ id, name, icon }) => ({ id, name, icon }));
}

/** Reads and validates a character from assets/characters/<id>. Throws with a readable message when invalid. */
export function loadCharacter(assetsRoot: string, id: string): CharacterBundle {
  const dir = join(assetsRoot, 'characters', id);
  const manifest = characterManifestSchema.parse(json(join(dir, 'manifest.json')));
  const files = new Set([manifest.icon, ...Object.values(manifest.animations).map((a) => a.sheet), ...Object.values(manifest.fx).map((f) => f.file)]);
  const images = Object.fromEntries([...files].map((f) => [f, dataUrl(join(dir, f))]));
  const foods = Object.fromEntries(FOOD_IDS.map((food) => {
    const { bowl, icon } = foodFiles(food);
    return [food, { bowl: dataUrl(join(assetsRoot, bowl)), icon: dataUrl(join(assetsRoot, icon)) }];
  })) as CharacterBundle['foods'];
  return { manifest, images, foods, accessories: loadAccessories(join(assetsRoot, 'accessories')) };
}
