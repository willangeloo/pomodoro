import { isTauri } from '@tauri-apps/api/core';
import { render } from 'preact';
import { tauriPopup } from './platform/tauri';
import { webPopup } from './platform/web';
import { PopupWindow } from './ui/PopupWindow';
import './ui/styles.css';

render(<PopupWindow link={isTauri() ? tauriPopup : webPopup} />, document.getElementById('app')!);
