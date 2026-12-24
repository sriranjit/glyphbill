import { useEffect, useState } from 'react';

interface NumericInputProps {
  value: number | null | undefined;
  onChange: (value: number) => void;
  onChangeNullable?: (value: number | null) => void;
  allowDecimal?: boolean;
  maxDecimals?: number;
  placeholder?: string;
  prefix?: string;
  suffix?: string;
  align?: 'left' | 'right';
  size?: 'md' | 'sm';
  disabled?: boolean;
  hasError?: boolean;
  className?: string;
  maxLength?: number;
  ariaLabel?: string;
}

/**
 * Strict Numeric Input:
 * - Never allows typing or pasting letters or symbols (type="text" + strict digit/decimal filter)
 * - Displays `0` as a placeholder instead of a pre-filled stuck "0" value
 * - Optional inline prefix (₹) or suffix (%) without messy label parentheses
 */
export function NumericInput({
  value,
  onChange,
  onChangeNullable,
  allowDecimal = true,
  maxDecimals = 2,
  placeholder = '0',
  prefix,
  suffix,
  align = 'left',
  size = 'md',
  disabled = false,
  hasError = false,
  className = '',
  maxLength = 12,
  ariaLabel,
}: NumericInputProps) {
  const formatProp = (v: number | null | undefined): string => {
    if (v === null || v === undefined || !Number.isFinite(v) || v === 0) return '';
    return String(v);
  };

  const [text, setText] = useState<string>(() => formatProp(value));

  useEffect(() => {
    const parsedLocal = text === '' || text === '.' ? 0 : parseFloat(text);
    const propNum = value === null || value === undefined || !Number.isFinite(value) ? 0 : value;
    if (Math.abs(parsedLocal - propNum) > 1e-9 || (propNum === 0 && text !== '' && text !== '0.')) {
      setText(formatProp(value));
    }
  }, [value]);

  const sanitize = (raw: string): string => {
    if (!allowDecimal) {
      return raw.replace(/\D/g, '').slice(0, maxLength);
    }
    const cleaned = raw.replace(/[^0-9.]/g, '');
    const parts = cleaned.split('.');
    if (parts.length <= 1) return cleaned.slice(0, maxLength);
    const intPart = parts[0];
    const decPart = parts.slice(1).join('').slice(0, maxDecimals);
    return `${intPart}.${decPart}`.slice(0, maxLength);
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const next = sanitize(e.target.value);
    setText(next);
    if (next === '' || next === '.') {
      onChange(0);
      onChangeNullable?.(null);
      return;
    }
    const parsed = allowDecimal ? parseFloat(next) : parseInt(next, 10);
    if (Number.isFinite(parsed)) {
      onChange(parsed);
      onChangeNullable?.(parsed);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    const allowedControl = [
      'Backspace',
      'Delete',
      'Tab',
      'Escape',
      'Enter',
      'ArrowLeft',
      'ArrowRight',
      'ArrowUp',
      'ArrowDown',
      'Home',
      'End',
    ];
    if (e.ctrlKey || e.metaKey || e.altKey || allowedControl.includes(e.key)) return;
    if (/^[0-9]$/.test(e.key)) return;
    if (allowDecimal && e.key === '.' && !text.includes('.')) return;
    e.preventDefault();
  };

  const handleBlur = () => {
    if (text === '.' || text === '0' || text === '0.0' || text === '0.00') {
      setText('');
      onChange(0);
      onChangeNullable?.(null);
    } else if (text.endsWith('.')) {
      setText(text.slice(0, -1));
    }
  };

  return (
    <div
      className={`gb-field-box ${size === 'sm' ? 'gb-field-sm' : ''} ${hasError ? 'gb-input-error' : ''} ${
        disabled ? 'opacity-55 pointer-events-none' : ''
      } ${className}`}
    >
      {prefix && (
        <span className="shrink-0 text-xs font-medium select-none" style={{ color: 'var(--fg-muted)' }}>
          {prefix}
        </span>
      )}
      <input
        type="text"
        inputMode={allowDecimal ? 'decimal' : 'numeric'}
        autoComplete="off"
        disabled={disabled}
        value={text}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        onBlur={handleBlur}
        placeholder={placeholder}
        aria-label={ariaLabel}
        className={`tabular ${align === 'right' ? 'text-right' : 'text-left'}`}
      />
      {suffix && (
        <span className="shrink-0 text-xs font-medium select-none" style={{ color: 'var(--fg-muted)' }}>
          {suffix}
        </span>
      )}
    </div>
  );
}
