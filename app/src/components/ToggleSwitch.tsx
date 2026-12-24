interface ToggleSwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  description?: string;
  disabled?: boolean;
}

/**
 * Tactile animated toggle switch replacing raw browser checkboxes in settings & rules.
 */
export function ToggleSwitch({ checked, onChange, label, description, disabled = false }: ToggleSwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="flex w-full items-center justify-between gap-4 py-2.5 px-1 text-left bg-transparent border-0 cursor-pointer transition-colors disabled:opacity-50 disabled:cursor-not-allowed group"
    >
      <div className="min-w-0">
        <div
          className="text-[12.5px] font-medium transition-colors"
          style={{ color: checked ? 'var(--fg-primary)' : 'var(--fg-secondary)' }}
        >
          {label}
        </div>
        {description && (
          <div className="text-[11px] mt-0.5" style={{ color: 'var(--fg-muted)' }}>
            {description}
          </div>
        )}
      </div>

      <span className={`gb-switch shrink-0 ${checked ? 'checked' : ''}`} aria-hidden="true">
        <span className="gb-switch-thumb" />
      </span>
    </button>
  );
}
