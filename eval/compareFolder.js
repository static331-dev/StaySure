/**
 * Compare real photos with each other using the same pHash as StaySure.
 *
 * Put photos (.jpg/.jpeg/.png/.webp) in a folder, then run from the repo root:
 *   node eval/compareFolder.js path/to/folder
 *
 * It prints how different every pair of photos is (0-64 bits).
 * Pairs at or below the threshold (default 5) would be flagged for admin review.
 */
const { createRequire } = require('module');
const path = require('path');
const fs = require('fs');

const requireFromBackend = createRequire(path.resolve(__dirname, '../backend/package.json'));
const { validateAndComputePhash, hammingDistance } = require('../backend/services/hashing');
requireFromBackend('sharp'); // fail early with a clear message if backend deps are missing

const THRESHOLD = Number(process.env.PHASH_THRESHOLD || 5);

async function main() {
  const dir = process.argv[2];
  if (!dir || !fs.existsSync(dir)) {
    console.log('Usage: node eval/compareFolder.js path/to/folder');
    process.exit(1);
  }

  const files = fs
    .readdirSync(dir)
    .filter((f) => /\.(jpe?g|png|webp)$/i.test(f))
    .sort();
  if (files.length < 2) {
    console.log('Put at least 2 photos in the folder.');
    process.exit(1);
  }

  const items = [];
  for (const f of files) {
    const buf = fs.readFileSync(path.join(dir, f));
    const phash = await validateAndComputePhash(buf);
    items.push({ name: f, phash });
  }

  const pairs = [];
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      pairs.push({
        a: items[i].name,
        b: items[j].name,
        distance: hammingDistance(items[i].phash, items[j].phash),
      });
    }
  }
  pairs.sort((x, y) => x.distance - y.distance);

  console.log(`\nThreshold: ${THRESHOLD} (pairs at or below it get flagged)\n`);
  for (const p of pairs) {
    const flag = p.distance <= THRESHOLD ? 'FLAGGED' : 'ok';
    console.log(`${String(p.distance).padStart(2)} bits  ${flag.padEnd(8)} ${p.a}  <->  ${p.b}`);
  }
  const flagged = pairs.filter((p) => p.distance <= THRESHOLD).length;
  console.log(`\n${flagged} of ${pairs.length} pairs flagged.\n`);
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
