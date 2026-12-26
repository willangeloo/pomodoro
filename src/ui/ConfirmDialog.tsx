import type { ComponentChildren } from 'preact';
import { Dialog } from './Dialog';

interface Props {
  heading: string;
  confirm: string;
  cancel: string;
  onConfirm: () => void;
  onClose: () => void;
  children: ComponentChildren;
}

/** Asks before something that cannot be undone. */
export function ConfirmDialog({ heading, confirm, cancel, onConfirm, onClose, children }: Props) {
  return (
    <Dialog heading={heading} onClose={onClose}>
      <p class="wrap">{children}</p>
      <div class="form-actions">
        <button type="button" onClick={onClose}>
          {cancel}
        </button>
        <button type="button" class="primary" onClick={onConfirm}>
          {confirm}
        </button>
      </div>
    </Dialog>
  );
}
