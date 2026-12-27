// P-F21 on real Windows: version 0.2.0 is replaced by a test build of this version, which then updates itself
// through its own buttons. Everything that must be refused is tried first.
// For a test computer: it REPLACES the app and its data. Used by CI, see .github/workflows/update-test.yml.
//   node scripts/check-update-windows.mjs <folder with old.exe, current.exe, new.exe, no-program.exe and *.sig>
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { chromium } from '@playwright/test';

if (!process.env.CI) throw new Error('This replaces Pomodoro and its data, so it only runs in CI.');
const folder = process.argv[2];
const NEW = '0.99.0';
const exe = join(process.env.LOCALAPPDATA, 'Pomodoro', 'pomodoro.exe');
const dataFolder = join(process.env.APPDATA, 'app.pomodoro.desktop');
const dataFile = join(dataFolder, 'data.json');
const readData = () => JSON.parse(readFileSync(dataFile, 'utf8'));
const powershell = (command) => execFileSync('powershell', ['-NoProfile', '-Command', command], { encoding: 'utf8' }).trim();
const installed = () =>
  powershell(
    "(Get-ItemProperty 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*' | ? DisplayName -eq 'Pomodoro').DisplayVersion",
  );
const running = () => powershell('@(Get-Process pomodoro -ErrorAction SilentlyContinue).Count') !== '0';

async function until(what, seconds, condition) {
  for (let i = 0; i < seconds * 2; i++) {
    if (await condition()) return;
    await sleep(500);
  }
  throw new Error(`${what} did not happen within ${seconds} s`);
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

// The place where the test build looks for updates.
const file = readFileSync(join(folder, 'new.exe'));
const signature = (name) => readFileSync(join(folder, name), 'utf8');
const good = { version: NEW, signature: signature('new.sig'), file };
let offer = good;
const server = createServer((request, response) => {
  if (request.url === '/latest.json') {
    if (!offer) return response.writeHead(404).end();
    const url = offer.url ?? 'http://127.0.0.1:8765/new.exe';
    const platforms = { 'windows-x86_64': { signature: offer.signature, url } };
    return response.end(JSON.stringify({ version: offer.version, notes: '- <b>New</b> things', platforms }));
  }
  response.writeHead(200, { 'Content-Length': offer.file.length });
  if (offer.stalls) return response.write(offer.file.subarray(0, 100_000));
  response.end(offer.file);
}).listen(8765, '127.0.0.1');

let browser;
async function start(env = {}) {
  spawn(exe, [], {
    detached: true,
    stdio: 'ignore',
    env: { ...process.env, ...env },
  }).unref();
  let page;
  await until('Reaching the page of the app', 40, async () => {
    browser = await chromium.connectOverCDP('http://127.0.0.1:9222').catch(() => undefined);
    page = browser?.contexts()[0]?.pages()[0];
    if (!page) await browser?.close(); // Too early: connect again.
    return page !== undefined;
  });
  page.setDefaultTimeout(15_000);
  const go = (name) => page.getByRole('navigation').getByRole('button', { name, exact: true }).click();
  await go('Settings');
  return { page, go, status: page.getByTestId('update-status'), button: (name) => page.getByRole('button', { name, exact: true }) };
}
async function stop() {
  await browser.close();
  powershell('Get-Process pomodoro -ErrorAction SilentlyContinue | % { [void]$_.CloseMainWindow() }');
  await until('Closing the app', 15, () => !running());
  await sleep(2000);
}

// 0.2.0 with data, then this version over it
const old = {
  version: 2,
  settings: { delayMinutes: 4, quickBreakMinutes: 5, shortStart: false, autoStart: false, muted: true, theme: 'dark' },
  profiles: [
    { id: 'standard', name: 'Standard', focusMinutes: 40, shortBreakMinutes: 5, longBreakMinutes: 15, longBreakInterval: 4 },
  ],
  activeProfileId: 'standard',
  presets: [{ id: 'a', name: 'Write', blocks: 3, profileId: 'standard' }],
  loadedPresetId: 'a',
  history: [
    { id: 'r1', kind: 'focus', startedAt: 1767258000000, endedAt: 1767260400000, plannedMs: 2400000, actualMs: 2400000, taskId: 'a', taskName: 'Write', status: 'completed' },
  ],
  timer: {
    kind: 'focus', status: 'idle', plannedMs: 2400000, addedMs: 0, elapsedMs: 0, resumedAt: null, startedAt: null,
    lastSeenAt: null, completedInCycle: 0, run: 1, doneInRun: 0, fresh: true, waitingFocus: null,
  },
};
function assertDataKept(when) {
  const { settings, presets, history, loadedPresetId } = readData();
  const kept = settings.delayMinutes === 4 && settings.muted && settings.theme === 'dark' && presets[0]?.name === 'Write';
  assert(kept && history[0]?.id === 'r1' && loadedPresetId === 'a', `${when}, the data is not as before: ${JSON.stringify(readData())}`);
}
if (existsSync(dataFolder)) rmSync(dataFolder, { recursive: true });
mkdirSync(dataFolder, { recursive: true });
writeFileSync(dataFile, JSON.stringify(old));
execFileSync(join(folder, 'old.exe'), ['/S']);
assert(installed() === '0.2.0', `0.2.0 was not installed, but '${installed()}'`);
execFileSync(join(folder, 'current.exe'), ['/S']);
const current = installed();
assert(current !== '0.2.0' && current !== NEW, `This version was not installed, but '${installed()}'`);

let app = await start();
await app.page.getByRole('switch', { name: 'Repeat the sound until I react' }).waitFor();
assertDataKept(`After ${current} was installed over 0.2.0`);
console.log(`0.2.0 -> ${current}: data kept, new settings have their defaults`);

// What must be refused
const COULD_NOT_CHECK = 'Could not check. Try again later.';
const NOT_VERIFIED = 'The update could not be verified';
const FAILED = 'The download failed. Try again.';
const broken = Buffer.from(file);
broken[broken.length >> 1] ^= 1;
const refusals = [
  ['no update information', null, COULD_NOT_CHECK],
  ['a file on another server', { ...good, url: 'https://example.com/new.exe' }, COULD_NOT_CHECK],
  ['an older version', { ...good, version: '0.1.0' }, 'You have the newest version.'],
  ['signed with another key', { ...good, signature: signature('other.sig') }, NOT_VERIFIED],
  ['a signature without a version', { ...good, signature: signature('no-version.sig') }, NOT_VERIFIED],
  ['an old version under a higher number', { ...good, signature: signature('old-version.sig') }, NOT_VERIFIED],
  ['a broken file', { ...good, file: broken }, NOT_VERIFIED],
  ['a download that stalls for 30 seconds', { ...good, stalls: true }, FAILED],
];
for (const [what, wrong, text] of refusals) {
  offer = wrong;
  await app.button('Check for updates').click();
  if (text === NOT_VERIFIED || text === FAILED) await app.button('Download').click();
  await app.status.getByText(text).waitFor({ timeout: 45_000 });
  assert(installed() === current && running(), `${what}: something was installed or the app closed`);
  console.log(`Refused: ${what} -> "${await app.status.locator('p').first().textContent()}"`);
}

// Windows does not start the installer
async function installerDoesNotStart(what) {
  await app.button('Check for updates').click();
  await app.button('Download').click();
  await app.status.getByText(`Version ${NEW} is ready.`).waitFor();
  await app.button('Restart and update').click();
  const message = app.status.getByText('Windows did not start the installer.');
  await until(`${what}: the message`, 30, async () => {
    if (await message.isVisible()) return true;
    // Windows may show a message of its own first.
    powershell("(New-Object -ComObject WScript.Shell).SendKeys('{ESC}')");
    return false;
  });
  const seen = powershell(
    `. scripts/windows-app.ps1; $id = (Get-Process pomodoro).Id; "$([Win]::Find($id) -ne 0) $($null -ne [Win]::IconRect([Win]::TrayWindow($id)))"`,
  );
  assert(seen === 'True True', `${what}: window and tray icon on screen: ${seen}`);
  console.log(`Installer not started, ${what}: the app stays, with window and tray icon, and says so`);
}
offer = { ...good, file: readFileSync(join(folder, 'no-program.exe')), signature: signature('no-program.sig') };
await installerDoesNotStart('not a program');
await stop();
offer = good;
app = await start({ TEMP: 'C:\\does-not-exist', TMP: 'C:\\does-not-exist' });
await installerDoesNotStart('no folder for it');
await stop();

// The update itself, with a block in progress
app = await start();
await app.button('Check for updates').click();
await app.status.getByText(`Version ${NEW} is available.`).waitFor();
await app.status.getByText('<b>New</b> things').waitFor();
// The download ends while the window is hidden next to the clock: nothing may open by itself.
const mainWindowShown = () => powershell('. scripts/windows-app.ps1; [Win]::Find((Get-Process pomodoro).Id) -ne 0') === 'True';
powershell('. scripts/windows-app.ps1; [void][Win]::ShowWindow([Win]::Find((Get-Process pomodoro).Id), 6)');
await until('Hiding to the tray', 10, () => !mainWindowShown());
// Playwright's own clicks and waits need a visible page.
await app.button('Download').evaluate((button) => button.click());
await until('The download', 30, async () => (await app.status.textContent()).includes(`Version ${NEW} is ready.`));
await sleep(3000);
assert(!mainWindowShown() && installed() === current, 'Something opened or was installed by itself after the download');
console.log('Download ended with the window hidden: nothing opened by itself');
spawn(exe, [], { detached: true, stdio: 'ignore' }).unref(); // Brings the window back.
await until('Showing the window again', 10, mainWindowShown);
await app.go('Timer');
await app.button('Start').click();
await sleep(1500);
await app.page.getByTestId('update-line').getByRole('button', { name: 'Restart and update' }).click();
await app.button('End block').click();
await until('Installing the new version', 60, () => installed() === NEW);
await until('Opening again', 30, () => running() && mainWindowShown());
const runs = powershell('(Get-Process pomodoro).MainModule.FileVersionInfo.ProductVersion');
assert(runs === NEW, `Version ${runs} was opened instead of ${NEW}`);
await sleep(3000);
assertDataKept(`After the update to ${NEW}`);
const last = readData().history.at(-1);
assert(last.status === 'interrupted' && last.actualMs > 0, `The block was not saved: ${JSON.stringify(last)}`);
console.log(`${current} -> ${installed()} with the button: installed, opened again, data kept, block saved as interrupted`);
powershell('Get-Process pomodoro | % { [void]$_.CloseMainWindow() }');
server.close();
process.exit(0);
