// Utilitário de manutenção. O aplicativo usa os arquivos já preparados em public/.
const { readFile, writeFile, mkdir } = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const JSZip = require('jszip');
const sharp = require('sharp');

const revision = '446bb9a3d0c3beb6b84f7c9d77dfc8af707a2ab6';
const root = path.resolve(__dirname, '../public');
const output = path.join(root, 'exercises');
const size = 360;
const catalog = require(path.join(root, 'catalog.json'));

async function render(zip, records, exercise) {
  const key = exercise.source;
  const positions = records.get(key).png;
  // Algumas ilustrações do repositório existem apenas como exportações do Illustrator.
  const files = positions.length
    ? positions.map(p => 'dist/' + p)
    : ['S', 'F'].map(state => 'src/images-ai/' + key + '-' + state + '.ai.png');
  const frames = await Promise.all(files.map(async filename => {
    const entry = zip.file('data-' + revision + '/' + filename);
    assert(entry, 'Ilustração ausente para ' + key);
    return sharp(await entry.async('nodebuffer'))
      .flatten({ background: '#fff' })
      .resize(size, size, { fit: 'contain', background: '#fff' })
      .toColourspace('srgb').raw().toBuffer();
  }));
  assert(frames.length >= 2 && !frames[0].equals(frames[1]), 'Faltam posições em ' + key);
  const raw = { width: size, height: size * frames.length, channels: 3, pageHeight: size };
  const gif = await sharp(Buffer.concat(frames), { raw })
    .gif({ colours: 64, dither: 0, delay: frames.map(() => 950), loop: 0 })
    .toBuffer();
  await writeFile(path.join(output, exercise.id + '.gif'), gif);
}

async function main() {
  const sourceZip = process.argv[2];
  const zip = sourceZip ? await JSZip.loadAsync(await readFile(sourceZip)) : null;
  const records = zip && new Map(JSON.parse(
    await zip.file('data-' + revision + '/dist/exercises.json').async('string')
  ).map(record => [record.id, record]));
  await mkdir(output, { recursive: true });
  const uniqueIds = new Set();
  const uniqueGifs = new Map();
  let total = 0;
  let wikiCount = 0;
  let originalCount = 0;
  for (const e of catalog) {
    assert(/^[a-z0-9-]+$/.test(e.id) && !uniqueIds.has(e.id), 'ID inválido ou repetido ' + e.id);
    assert.equal(e.gif, '/exercises/' + e.id + '.gif');
    assert(e.name && e.equipment && e.muscle && typeof e.unilateral === 'boolean');
    uniqueIds.add(e.id);
    if (/^\d{4}$/.test(e.source)) {
      if (zip) await render(zip, records, e);
    } else if (e.source === 'EvoLift') {
      originalCount++;
    } else {
      assert(/^\w+\.gif$/.test(e.source), 'Fonte desconhecida ' + e.source);
      wikiCount++;
    }
    const data = await readFile(path.join(root, e.gif));
    const metadata = await sharp(data, { animated: true }).metadata();
    assert(metadata.format === 'gif' && metadata.pages > 1 && metadata.loop === 0, 'GIF inválido ' + e.id);
    const hash = crypto.createHash('sha256').update(data).digest('hex');
    if (uniqueGifs.has(hash)) console.warn('Ilustrações iguais em', e.id, uniqueGifs.get(hash));
    uniqueGifs.set(hash, e.id);
    total += data.length;
  }
  console.log({
    total: catalog.length, wikimedia: wikiCount, evolift: originalCount, everkinetic: catalog.length - wikiCount - originalCount,
    gifsDistintos: uniqueGifs.size, bytes: total
  });
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
