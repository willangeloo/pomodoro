import type { ComponentChild } from 'preact';
import { useState } from 'preact/hooks';
import type { App } from '../core/app';
import { strings } from '../i18n';
import { ConfirmDialog } from './ConfirmDialog';

const t = strings.endBlock;

/** Runs an action that makes a fresh start, asking first when that ends a block. */
export function useEndBlock(app: App, body = t.body): { ask: (action: () => void) => void; dialog: ComponentChild } {
  const [pending, setPending] = useState<{ action: () => void } | null>(null);
  const close = () => setPending(null);
  return {
    ask: (action) => (app.blockInProgress ? setPending({ action }) : action()),
    dialog: pending && (
      <ConfirmDialog
        heading={t.heading}
        confirm={t.confirm}
        cancel={t.cancel}
        onClose={close}
        onConfirm={() => {
          close();
          pending.action();
        }}
      >
        {body}
      </ConfirmDialog>
    ),
  };
}
