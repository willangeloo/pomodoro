import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { checkSignature, notesOf } from '../../scripts/update-info.mjs';

/** Signs with throwaway keys and the same tool as the release. */
const folder = mkdtempSync(join(tmpdir(), 'pomodoro-sign-'));
const signer = (...args: string[]) =>
  execFileSync(process.execPath, ['node_modules/@tauri-apps/cli/tauri.js', 'signer', ...args], { stdio: 'pipe' });
const installer = join(folder, 'setup.exe');
const file = Buffer.from('synthetic installer');

function sign(key: string, ...version: string[]): string {
  signer('sign', '-f', join(folder, key), '-p', 'test', ...version, installer);
  return readFileSync(`${installer}.sig`, 'utf8');
}

let publicKey = '';
let signature = '';
beforeAll(() => {
  writeFileSync(installer, file);
  for (const key of ['ours', 'other']) signer('generate', '--ci', '-p', 'test', '-w', join(folder, key));
  publicKey = readFileSync(join(folder, 'ours.pub'), 'utf8');
  signature = sign('ours', '--app-version', '0.4.0');
}, 60_000);
afterAll(() => rmSync(folder, { recursive: true }));

describe('P-F21-13 the release checks the signature like the app', () => {
  test('a fitting signature passes', () => {
    expect(() => checkSignature(file, signature, publicKey, '0.4.0')).not.toThrow();
  });

  test('anything else is refused with the reason', () => {
    expect(() => checkSignature(Buffer.from('changed'), signature, publicKey, '0.4.0')).toThrow('does not fit the installer');
    expect(() => checkSignature(file, signature, publicKey, '0.5.0')).toThrow('does not name version 0.5.0');
    expect(() => checkSignature(file, signature, '', '0.4.0')).toThrow('no valid public key');
    expect(() => checkSignature(file, '', publicKey, '0.4.0')).toThrow('not readable');
    const renamed = Buffer.from(signature, 'base64').toString('utf8').replace('version:0.4.0', 'version:0.5.0');
    expect(() => checkSignature(file, Buffer.from(renamed).toString('base64'), publicKey, '0.5.0')).toThrow('was changed');
    expect(() => checkSignature(file, sign('other', '--app-version', '0.4.0'), publicKey, '0.4.0')).toThrow('another key');
    expect(() => checkSignature(file, sign('ours'), publicKey, '0.4.0')).toThrow('does not name version');
  });
});

describe('P-F21-02 what is new comes from the changelog', () => {
  const changelog = '# Changelog\n\n## 0.4.0 (beta)\n\n- **Tray:** `x`\n\n## 0.4.0-old\n\n- Old\n';

  test('only the part of that version, as plain text', () => {
    expect(notesOf(changelog, '0.4.0')).toBe('- Tray: x');
  });

  test('a missing part is an error', () => {
    expect(() => notesOf(changelog, '0.5.0')).toThrow('no part for version 0.5.0');
  });

  test('the version of this app has its part', () => {
    const version = JSON.parse(readFileSync('package.json', 'utf8')).version;
    expect(notesOf(readFileSync('CHANGELOG.md', 'utf8'), version)).not.toBe('');
  });
});

test('P-F21-08 P-F21-10 the app looks only at the releases of the project and requires a signed version', () => {
  const { updater } = JSON.parse(readFileSync('src-tauri/tauri.conf.json', 'utf8')).plugins;
  expect({ ...updater, pubkey: '' }).toEqual({
    pubkey: '',
    endpoints: ['https://github.com/willangeloo/pomodoro/releases/latest/download/latest.json'],
    requireSignedVersion: true,
  });
});
