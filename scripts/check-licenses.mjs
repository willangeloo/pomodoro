// N10: fails when a dependency has a licence that is not permissive. No network needed after install.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const ALLOWED = new Set([
  'MIT', 'MIT-0', 'Apache-2.0', 'Apache-2.0 WITH LLVM-exception', 'BSD-2-Clause', 'BSD-3-Clause', '0BSD', 'ISC',
  'Zlib', 'Unicode-3.0', 'Unlicense', 'CC0-1.0', 'BlueOak-1.0.0', 'Python-2.0', 'BSL-1.0',
]);

// Weak, per-file copyleft; used unmodified. Tauri needs them, see docs/adr/0001-stack.md.
const EXCEPTIONS = new Map(
  ['cssparser', 'cssparser-macros', 'dtoa-short', 'option-ext', 'selectors'].map((name) => [name, 'MPL-2.0']),
);

/** Evaluates simple SPDX expressions: OR needs one allowed licence, AND needs all. */
function permissive(expression) {
  const text = expression.replaceAll('/', ' OR ').replace(/\s+/g, ' ').trim();
  const inner = text.replace(/\(([^()]*)\)/g, (_, group) => (permissive(group) ? 'MIT' : 'REFUSED'));
  return inner.split(' OR ').some((option) => option.split(' AND ').every((id) => ALLOWED.has(id.trim())));
}

const lock = JSON.parse(readFileSync('package-lock.json', 'utf8'));
const npm = Object.entries(lock.packages)
  .filter(([path]) => path !== '')
  .map(([path, p]) => ({ name: path.replace(/^.*node_modules\//, ''), license: p.license }));

const metadata = execFileSync(
  'cargo',
  ['metadata', '--locked', '--format-version', '1', '--filter-platform', 'x86_64-pc-windows-msvc'],
  { cwd: 'src-tauri', maxBuffer: 1 << 28, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] },
);
const { packages, resolve } = JSON.parse(metadata);
const used = new Set(resolve.nodes.map((node) => node.id));
const crates = packages.filter((p) => used.has(p.id));

const refused = [...npm, ...crates].filter(
  ({ name, license }) => !(license && permissive(license)) && EXCEPTIONS.get(name) !== license,
);
for (const { name, license } of refused) console.error(`Not allowed: ${name} (${license ?? 'no licence given'})`);
console.log(`${npm.length} npm packages and ${crates.length} crates checked, ${refused.length} refused.`);
process.exit(refused.length ? 1 : 0);
