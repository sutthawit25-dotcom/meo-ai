import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { accessorySchema, characterManifestSchema, type Accessory, type CharacterBundle } from '@shared/character';

const dataUrl = (file: string): string => `data:image/png;base64,${readFileSync(file).toString('base64')}`;
const json = (file: string): unknown => JSON.parse(readFileSync(file, 'utf8'));

function loadAccessories(root: string): CharacterBundle['accessories'] {
  const found: { def: Accessory; image: string }[] = [];
  let entries: string[] = [];
  try {
    entries = readdirSync(root, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name);
  } catch {
    return found; // the folder is optional
  }
  for (const name of entries) {
    try {
      const def = accessorySchema.parse(json(join(root, name, 'accessory.json')));
      found.push({ def, image: dataUrl(join(root, name, def.image)) });
    } catch (error) {
      console.warn(`[assets] skipped accessory "${name}":`, error);
    }
  }
  return found;
}

/** Reads and validates a character from assets/characters/<id>. Throws with a readable message when invalid. */
export function loadCharacter(assetsRoot: string, id: string): CharacterBundle {
  const dir = join(assetsRoot, 'characters', id);
  const manifest = characterManifestSchema.parse(json(join(dir, 'manifest.json')));
  const files = new Set([...Object.values(manifest.animations).map((a) => a.sheet), ...Object.values(manifest.fx).map((f) => f.file)]);
  const images = Object.fromEntries([...files].map((f) => [f, dataUrl(join(dir, f))]));
  return { manifest, images, accessories: loadAccessories(join(assetsRoot, 'accessories')) };
}
