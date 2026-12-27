import { once } from './once';

export function Switch({ label, on, onChange }: { label: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <button type="button" role="switch" class="switch" aria-checked={on} onClick={once(() => onChange(!on))}>
      <span class="track" aria-hidden="true" />
      {label}
    </button>
  );
}
