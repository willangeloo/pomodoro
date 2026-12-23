import { isTauri } from '@tauri-apps/api/core';
import { render } from 'preact';
import { App } from './core/app';
import { chime } from './platform/sound';
import { tauriPlatform } from './platform/tauri';
import { startTicker } from './platform/ticker';
import { webPlatform } from './platform/web';
import { AppView } from './ui/AppView';
import './ui/styles.css';

const platform = isTauri() ? tauriPlatform : webPlatform;

const app = await App.load({
  now: () => Date.now(),
  newId: () => crypto.randomUUID(),
  storage: platform.storage,
  notifier: platform.notifier,
  sound: chime,
  window: platform.window,
});
startTicker(app);
render(<AppView app={app} files={platform.files} />, document.getElementById('app')!);
platform.ready();
