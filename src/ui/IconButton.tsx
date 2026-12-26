import { Icon } from './Icon';

interface Props {
  icon: Parameters<typeof Icon>[0]['name'];
  label: string;
  onClick: (event: MouseEvent) => void;
  disabled?: boolean;
}

/** aria-disabled instead of disabled: the button keeps focus when it can no longer be used. */
export function IconButton({ icon, label, onClick, disabled = false }: Props) {
  return (
    <button type="button" class="icon-button" aria-label={label} title={label} aria-disabled={disabled} onClick={onClick}>
      <Icon name={icon} />
    </button>
  );
}
