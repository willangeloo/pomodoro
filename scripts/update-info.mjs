// P-F21-13: checks a signed installer the way the app does and writes latest.json, which tells the app
// about the new version. Needs no packages.
//   node scripts/update-info.mjs <installer> <signature file> <version> <download address of the folder> > latest.json
import { createHash, createPublicKey, verify } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { pathToFileURL } from 'node:url';

const lines = (base64) => Buffer.from(base64.trim(), 'base64').toString('utf8').split('\n');

/** Throws unless `signature` (of `tauri signer sign`) fits the file, the public key and the version. */
export function checkSignature(file, signature, publicKey, version) {
  const key = Buffer.from(lines(publicKey)[1] ?? '', 'base64');
  if (key.length !== 42) throw new Error('There is no valid public key in src-tauri/tauri.conf.json (plugins.updater.pubkey).');
  const [, first = '', comment = '', second = ''] = lines(signature);
  const signed = Buffer.from(first, 'base64');
  const trusted = comment.replace(/^trusted comment: /, '');
  // Both are: algorithm (2 bytes), key number (8), then the key (32) or the signature (64). "ED": of the file's hash.
  if (signed.length !== 74 || signed.toString('latin1', 0, 2) !== 'ED') throw new Error('The signature is not readable.');
  if (!signed.subarray(2, 10).equals(key.subarray(2, 10))) {
    throw new Error('The installer was signed with another key than the one in the app.');
  }
  const der = Buffer.concat([Buffer.from('302a300506032b6570032100', 'hex'), key.subarray(10)]);
  const ed25519 = createPublicKey({ key: der, format: 'der', type: 'spki' });
  const hash = createHash('blake2b512').update(file).digest();
  if (!verify(null, hash, ed25519, signed.subarray(10))) throw new Error('The signature does not fit the installer.');
  const whole = Buffer.concat([signed.subarray(10), Buffer.from(trusted)]);
  if (!verify(null, whole, ed25519, Buffer.from(second, 'base64'))) throw new Error('The comment of the signature was changed.');
  if (!trusted.split('\t').includes(`version:${version}`)) throw new Error(`The signature does not name version ${version}.`);
}

/** That version's part of the changelog, as plain text. */
export function notesOf(changelog, version) {
  const parts = changelog.replaceAll('\r', '').split(/^## /m).slice(1);
  const part = parts.find((p) => p.split(/\s/, 1)[0] === version);
  const text = part?.slice(part.indexOf('\n')).replaceAll(/\*\*|`/g, '').trim();
  if (!text) throw new Error(`CHANGELOG.md has no part for version ${version}.`);
  return text;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [installer, signatureFile, version, folder] = process.argv.slice(2);
  const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
  const publicKey = process.env.UPDATE_PUBLIC_KEY ?? JSON.parse(read('src-tauri/tauri.conf.json')).plugins.updater.pubkey;
  const signature = readFileSync(signatureFile, 'utf8').trim();
  checkSignature(readFileSync(installer), signature, publicKey, version);
  const info = {
    version,
    notes: notesOf(read('CHANGELOG.md'), version),
    pub_date: new Date().toISOString(),
    platforms: { 'windows-x86_64': { signature, url: `${folder}/${encodeURIComponent(basename(installer))}` } },
  };
  console.log(JSON.stringify(info, null, 2));
}
