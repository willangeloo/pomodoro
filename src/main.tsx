import { isTauri } from '@tauri-apps/api/core';
import { render } from 'preact';
import { App } from './core/app';
import { chime } from './platform/sound';
import { connectTauri } from './platform/tauri';
import { startTicker } from './platform/ticker';
import { browserPlatform } from './platform/web';
import { AppView } from './ui/AppView';
import './ui/styles.css';

const platform = isTauri() ? await connectTauri() : browserPlatform();

const app = await App.load({
  now: () => Date.now(),
  newId: () => crypto.randomUUID(),
  storage: platform.storage,
  notifier: platform.notifier,
  sound: chime,
  window: platform.window,
  popup: platform.popup,
  volume: platform.volume,
  updates: platform.updates,
});
platform.listen((event) => app.handle(event));
startTicker(app);
render(<AppView app={app} files={platform.files} />, document.getElementById('app')!);
platform.ready();
app.opened();
