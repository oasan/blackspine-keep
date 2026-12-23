// Сборка: PNG -> WebP (нужен cwebp), затем всё в один index.html, который открывается двойным щелчком.
import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';

const ART = {
  'room-entry': ['art/room-entry-v2', 80], 'room-stone': ['art/room-v1', 80], 'room-garden': ['art/room-garden-v2', 80],
  'room-vault': ['art/room-vault-v2', 80], 'room-ritual': ['art/room-ritual-v2', 80], 'room-crypt': ['art/room-crypt-v2', 82],
  'room-prison': ['art/room-prison-v2', 80], web: ['art/web-v1', 80, 560], sword: ['art/sword-v1', 88, 512], torch: ['art/torch-v1', 85, 512],
  hero: ['art3/hero-parts', 90], spider: ['art3/spider-parts', 88], queen: ['art3/statue-boss', 88],
  floor: ['art3/stone-floor', 80, 1024], wall: ['art3/stone-wall', 80, 1024], banner: ['art3/banner', 85, 512],
  sky: ['art3/sky', 80], title: ['art3/title', 80, 1600]
};
mkdirSync('build/art', { recursive: true });
for (const [name, [src, q, width]] of Object.entries(ART)) {
  const from = `images/${src}.png`, to = `build/art/${name}.webp`;
  if (existsSync(to) && statSync(to).mtimeMs > statSync(from).mtimeMs) continue;
  execFileSync('cwebp', ['-quiet', '-q', String(q), '-alpha_q', '90', ...(width ? ['-resize', String(width), '0'] : []), from, '-o', to]);
}
const font = f => `data:font/woff2;base64,${readFileSync(`node_modules/@fontsource/forum/files/forum-${f}-400-normal.woff2`).toString('base64')}`;
// Две игры из одних деталей: «node build.mjs escape» соберёт только «Побег»
const PAGES = { index: ['src/main.mjs', 'src/page.html'], escape: ['src/escape/main.mjs', 'src/escape/page.html'] };
for (const [name, [entry, page]] of Object.entries(PAGES)) {
  if (process.argv[2] && process.argv[2] !== name) continue;
  const result = await build({
    entryPoints: [entry], bundle: true, minify: true, write: false, format: 'iife', target: 'es2022',
    loader: { '.webp': 'dataurl', '.woff2': 'dataurl' }, logLevel: 'warning'
  });
  const html = readFileSync(page, 'utf8')
    .replace('/*FONTS*/', () => `@font-face{font-family:Forum;src:url(${font('latin')})}@font-face{font-family:Forum;src:url(${font('cyrillic')});unicode-range:U+0400-04FF,U+2116}`)
    .replace('/*GAME*/', () => result.outputFiles[0].text.replaceAll('</script', '<\\/script'));
  writeFileSync(`${name}.html`, html);
  console.log(`${name}.html — ${(html.length / 1048576).toFixed(1)} МБ`);
}
