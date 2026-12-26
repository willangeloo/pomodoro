import { expect, type Page } from '@playwright/test';
import type { DeviceEvent, PopupContent } from '../../src/core/popup';

// A made-up Windows device, put in place before the app loads. It only records what the app asks of it.

/** Release notes as a release could write them, with markup that must stay text. */
export const NOTES = '- A faster start\n<img src="x" onerror="window.hacked = true"> <b>not bold</b>';

export interface DeviceOptions {
  /** Which parts the device has; all of them unless said otherwise. */
  popup?: boolean;
  volume?: boolean;
  updates?: boolean;
  /** The Pomodoro window is the one in use. */
  inFront?: boolean;
  /** What a check finds: version 0.4.0, nothing, an error, or no answer yet. */
  check?: 'new' | 'none' | 'fail' | 'pending';
  notes?: string;
  openFails?: boolean;
  lowerFails?: boolean;
  /** 'hang' is an installer that started: the call does not come back. */
  install?: 'hang' | 'reject';
}

export interface FakeDevice {
  /** Every call to the device, in order, for example "volume.lower". */
  log: string[];
  popup: { call: 'open' | 'update' | 'close'; content: PopupContent | null }[];
  inFront: boolean;
  handler: ((event: DeviceEvent) => void) | null;
  /** The saved data at the moment the installer was started. */
  savedAtInstall: string | null;
  progress(fraction: number | null): void;
  finishDownload(): void;
  failDownload(message: string): void;
}

declare global {
  interface Window {
    device: FakeDevice;
  }
}

/** Call before `open`. */
export async function injectDevice(page: Page, options: DeviceOptions = {}): Promise<void> {
  await page.addInitScript(
    (o) => {
      let progress: (fraction: number | null) => void = () => undefined;
      let settle: { resolve(): void; reject(error: Error): void } | null = null;
      const device: FakeDevice = {
        log: [],
        popup: [],
        inFront: o.inFront ?? false,
        handler: null,
        savedAtInstall: null,
        progress: (fraction) => progress(fraction),
        finishDownload: () => settle!.resolve(),
        failDownload: (message) => settle!.reject(new Error(message)),
      };
      window.device = device;
      const popup = (call: 'open' | 'update' | 'close', content: PopupContent | null) => {
        device.log.push(`popup.${call}`);
        device.popup.push({ call, content: content && structuredClone(content) });
      };
      (window as unknown as { testDevice: object }).testDevice = {
        isInFront: () => device.inFront,
        listen: (handler: (event: DeviceEvent) => void) => void (device.handler = handler),
        ...(o.popup !== false && {
          popup: {
            open: async (content: PopupContent) => {
              popup('open', content);
              if (o.openFails) throw new Error('no window');
            },
            update: (content: PopupContent) => popup('update', content),
            close: () => popup('close', null),
          },
        }),
        ...(o.volume !== false && {
          volume: {
            lower: () => {
              device.log.push('volume.lower');
              if (o.lowerFails) throw new Error('no audio session');
            },
            restore: () => void device.log.push('volume.restore'),
          },
        }),
        ...(o.updates !== false && {
          updates: {
            check: () => {
              device.log.push('updates.check');
              const check = o.check ?? 'new';
              if (check === 'pending') return new Promise(() => undefined);
              if (check === 'fail') return Promise.reject(new Error('offline'));
              return Promise.resolve(check === 'none' ? null : { version: '0.4.0', notes: o.notes });
            },
            download: (onProgress: (fraction: number | null) => void) => {
              device.log.push('updates.download');
              progress = onProgress;
              return new Promise<void>((resolve, reject) => (settle = { resolve, reject }));
            },
            cancel: () => {
              device.log.push('updates.cancel');
              settle?.reject(new Error('cancelled'));
            },
            install: () => {
              device.log.push('updates.install');
              device.savedAtInstall = localStorage.getItem('pomodoro.data');
              return o.install === 'reject' ? Promise.reject(new Error('blocked')) : new Promise(() => undefined);
            },
          },
        }),
      };
    },
    { notes: NOTES, ...options },
  );
}

/** Sends an event as the tray or the small window would. */
export async function emit(page: Page, ...events: DeviceEvent[]): Promise<void> {
  await expect.poll(() => page.evaluate(() => window.device.handler !== null)).toBe(true);
  await page.evaluate((events) => events.forEach((event) => window.device.handler!(event)), events);
}

/** The Pomodoro window comes to the front, or leaves it. */
export async function setInFront(page: Page, inFront: boolean): Promise<void> {
  await page.evaluate((inFront) => (window.device.inFront = inFront), inFront);
  await emit(page, 'windowChanged');
}

export const calls = (page: Page, name: string): Promise<number> =>
  page.evaluate((name) => window.device.log.filter((entry) => entry === name).length, name);

/** What the small window shows now; null when it is closed. */
export const shown = (page: Page): Promise<PopupContent | null> =>
  page.evaluate(() => window.device.popup.at(-1)?.content ?? null);

export const shownView = async (page: Page) => (await shown(page))?.view ?? null;

/** The views the small window was opened with, in order. */
export const opened = (page: Page) =>
  page.evaluate(() => window.device.popup.filter((c) => c.call === 'open').map((c) => c.content!.view));

/**
 * Real time for the app to look at the fake clock a few times, before asserting that nothing happened.
 * (The app's ticker runs in a worker, which the fake clock does not stop.)
 */
export const settle = (page: Page) => page.waitForTimeout(600);
