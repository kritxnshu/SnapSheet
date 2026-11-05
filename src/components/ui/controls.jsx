import { forwardRef, useEffect, useId, useRef, useState } from 'react';
import { MinusIcon, PlusIcon } from './icons';

const cx = (...classes) => classes.filter(Boolean).join(' ');

const BUTTON_VARIANTS = {
  primary: 'bg-ink text-surface hover:bg-ink/85 disabled:bg-ink/30',
  secondary: 'border border-line bg-surface text-ink hover:border-ink-faint/60 hover:bg-raised disabled:text-ink-faint',
  ghost: 'text-ink-soft hover:bg-raised hover:text-ink disabled:text-ink-faint/60',
  danger: 'text-danger hover:bg-danger/10 disabled:text-danger/40',
  accent: 'bg-accent text-white hover:bg-accent/90 disabled:bg-accent/40',
};

const BUTTON_SIZES = {
  sm: 'h-8 gap-1.5 rounded-lg px-2.5 text-[13px]',
  md: 'h-9 gap-2 rounded-lg px-3.5 text-sm',
  lg: 'h-11 gap-2 rounded-xl px-5 text-[15px]',
};

export const Button = forwardRef(function Button(
  { variant = 'secondary', size = 'md', className, children, type = 'button', ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={cx(
        'inline-flex select-none items-center justify-center whitespace-nowrap font-medium transition-colors disabled:cursor-not-allowed',
        BUTTON_VARIANTS[variant],
        BUTTON_SIZES[size],
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
});

export const IconButton = forwardRef(function IconButton(
  { label, className, children, active = false, size = 'md', type = 'button', ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      aria-label={label}
      title={props.title ?? label}
      className={cx(
        'inline-flex shrink-0 items-center justify-center rounded-lg transition-colors disabled:cursor-not-allowed disabled:opacity-35',
        size === 'sm' ? 'h-8 w-8' : 'h-9 w-9',
        active ? 'bg-accent-wash text-accent' : 'text-ink-soft hover:bg-raised hover:text-ink',
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
});

export function Segmented({ options, value, onChange, label, size = 'md', className }) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cx('grid gap-0.5 rounded-lg bg-raised p-0.5 ring-1 ring-inset ring-line', className)}
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      {options.map((option) => {
        const selected = option.value === value;

        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={selected}
            title={option.title}
            onClick={() => onChange(option.value)}
            className={cx(
              'inline-flex min-w-0 items-center justify-center gap-1.5 rounded-md font-medium transition-colors',
              size === 'sm' ? 'h-7 px-2 text-xs' : 'h-8 px-2.5 text-[13px]',
              selected ? 'bg-surface text-ink shadow-[0_1px_2px_rgb(0_0_0/0.08)] ring-1 ring-line' : 'text-ink-soft hover:text-ink',
            )}
          >
            {option.icon}
            <span className="truncate">{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export function Field({ label, hint, children, className, action }) {
  return (
    <div className={cx('space-y-1.5', className)}>
      {(label || action) && (
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-[13px] font-medium text-ink">{label}</span>
          {action}
        </div>
      )}
      {children}
      {hint && <p className="text-xs leading-5 text-ink-faint">{hint}</p>}
    </div>
  );
}

export function Slider({ label, value, min, max, step = 0.01, onChange, onCommit, format, onReset, disabled }) {
  const id = useId();
  const isDefault = onReset && Math.abs(value - (onReset.defaultValue ?? 0)) < 1e-6;

  return (
    <div className={cx('space-y-1', disabled && 'opacity-50')}>
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="text-[13px] text-ink-soft">{label}</label>
        <button
          type="button"
          onClick={() => {
            if (onReset && !isDefault) {
              onReset.reset();
            }
          }}
          title={onReset && !isDefault ? 'Reset' : undefined}
          className={cx('num rounded px-1 text-xs text-ink', onReset && !isDefault ? 'hover:bg-raised' : 'cursor-default')}
        >
          {format ? format(value) : value}
        </button>
      </div>
      <input
        id={id}
        type="range"
        className="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(Number(event.target.value))}
        onPointerUp={() => onCommit?.()}
        onKeyUp={() => onCommit?.()}
        onBlur={() => onCommit?.()}
      />
    </div>
  );
}

export function NumberInput({ value, onChange, min, max, step = 1, suffix, label, className, decimals = 1 }) {
  const [draft, setDraft] = useState(null);
  const format = (number) => {
    const rounded = Math.round(number * 10 ** decimals) / 10 ** decimals;
    return `${rounded}`;
  };

  const commit = (text) => {
    const parsed = Number.parseFloat(text);
    setDraft(null);

    if (!Number.isFinite(parsed)) {
      return;
    }

    onChange(Math.min(max ?? Infinity, Math.max(min ?? -Infinity, parsed)));
  };

  return (
    <label className={cx('flex h-9 items-center rounded-lg border border-line bg-raised pr-2.5 transition-colors focus-within:border-accent focus-within:bg-surface', className)}>
      {label && <span className="pl-2.5 text-xs text-ink-faint">{label}</span>}
      <input
        type="text"
        inputMode="decimal"
        value={draft ?? format(value)}
        onFocus={(event) => event.target.select()}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={(event) => commit(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            commit(event.currentTarget.value);
            event.currentTarget.blur();
          } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
            event.preventDefault();
            const delta = (event.key === 'ArrowUp' ? 1 : -1) * step * (event.shiftKey ? 10 : 1);
            onChange(Math.min(max ?? Infinity, Math.max(min ?? -Infinity, value + delta)));
            setDraft(null);
          } else if (event.key === 'Escape') {
            setDraft(null);
            event.currentTarget.blur();
          }
        }}
        className="num w-full min-w-0 bg-transparent px-2.5 text-sm text-ink outline-none"
      />
      {suffix && <span className="text-xs text-ink-faint">{suffix}</span>}
    </label>
  );
}

export function Stepper({ value, min = 1, max = 99, onChange, label }) {
  return (
    <div className="flex h-9 items-center rounded-lg border border-line bg-raised">
      <button
        type="button"
        aria-label={`Fewer ${label}`}
        disabled={value <= min}
        onClick={() => onChange(Math.max(min, value - 1))}
        className="flex h-full w-9 items-center justify-center rounded-l-lg text-ink-soft transition-colors hover:bg-surface hover:text-ink disabled:opacity-35"
      >
        <MinusIcon size={15} />
      </button>
      <input
        aria-label={label}
        inputMode="numeric"
        value={value}
        onFocus={(event) => event.target.select()}
        onChange={(event) => {
          const parsed = Number.parseInt(event.target.value, 10);

          if (Number.isFinite(parsed)) {
            onChange(Math.min(max, Math.max(min, parsed)));
          }
        }}
        className="num h-full w-full min-w-0 border-x border-line bg-transparent text-center text-sm text-ink outline-none focus:bg-surface"
      />
      <button
        type="button"
        aria-label={`More ${label}`}
        disabled={value >= max}
        onClick={() => onChange(Math.min(max, value + 1))}
        className="flex h-full w-9 items-center justify-center rounded-r-lg text-ink-soft transition-colors hover:bg-surface hover:text-ink disabled:opacity-35"
      >
        <PlusIcon size={15} />
      </button>
    </div>
  );
}

export function Select({ value, onChange, children, className, label }) {
  return (
    <div className={cx('relative', className)}>
      <select
        aria-label={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="field appearance-none pr-8"
      >
        {children}
      </select>
      <svg viewBox="0 0 20 20" aria-hidden="true" className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint">
        <path d="M6 8l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  );
}

export function Switch({ checked, onChange, label, description }) {
  const id = useId();

  return (
    <div className="flex items-start justify-between gap-3">
      <label htmlFor={id} className="min-w-0 cursor-pointer">
        <span className="block text-[13px] font-medium text-ink">{label}</span>
        {description && <span className="block text-xs leading-5 text-ink-faint">{description}</span>}
      </label>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={cx(
          'relative mt-0.5 h-5 w-9 shrink-0 rounded-full transition-colors',
          checked ? 'bg-accent' : 'bg-line',
        )}
      >
        <span
          className={cx(
            'absolute left-0 top-0.5 h-4 w-4 rounded-full bg-white shadow-[0_1px_2px_rgb(0_0_0/0.3)] transition-transform',
            checked ? 'translate-x-[18px]' : 'translate-x-0.5',
          )}
        />
      </button>
    </div>
  );
}

export function Swatches({ colors, value, onChange, label }) {
  const isCustom = !colors.some((color) => color.value.toLowerCase() === (value ?? '').toLowerCase());

  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap items-center gap-1.5">
      {colors.map((color) => {
        const selected = color.value.toLowerCase() === (value ?? '').toLowerCase();

        return (
          <button
            key={color.value}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={color.label}
            title={color.label}
            onClick={() => onChange(color.value)}
            className={cx(
              'h-7 w-7 rounded-full ring-1 ring-inset ring-black/10 transition-shadow',
              selected && 'shadow-[0_0_0_2px_rgb(var(--surface)),0_0_0_4px_rgb(var(--accent))]',
            )}
            style={{ background: color.value }}
          />
        );
      })}
      <label
        title="Pick a colour"
        className={cx(
          'relative flex h-7 w-7 cursor-pointer items-center justify-center overflow-hidden rounded-full ring-1 ring-inset ring-line',
          isCustom && 'shadow-[0_0_0_2px_rgb(var(--surface)),0_0_0_4px_rgb(var(--accent))]',
        )}
        style={{ background: isCustom ? value : 'conic-gradient(#f43f5e, #f59e0b, #84cc16, #06b6d4, #6366f1, #d946ef, #f43f5e)' }}
      >
        <span className="sr-only">Custom colour</span>
        <input
          type="color"
          value={/^#[0-9a-f]{6}$/i.test(value ?? '') ? value : '#ffffff'}
          onChange={(event) => onChange(event.target.value)}
          className="absolute inset-0 cursor-pointer opacity-0"
        />
      </label>
    </div>
  );
}

export function Kbd({ children }) {
  return (
    <kbd className="inline-flex h-5 min-w-5 items-center justify-center rounded border border-line bg-raised px-1 font-sans text-[11px] font-medium text-ink-soft">
      {children}
    </kbd>
  );
}

export function Popover({ open, onClose, anchorRef, children, align = 'start', className }) {
  const panelRef = useRef(null);

  useEffect(() => {
    if (!open) {
      return undefined;
    }

    const handlePointer = (event) => {
      if (!panelRef.current?.contains(event.target) && !anchorRef.current?.contains(event.target)) {
        onClose();
      }
    };
    const handleKey = (event) => {
      if (event.key === 'Escape') {
        onClose();
        anchorRef.current?.focus();
      }
    };

    document.addEventListener('pointerdown', handlePointer);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('pointerdown', handlePointer);
      document.removeEventListener('keydown', handleKey);
    };
  }, [anchorRef, onClose, open]);

  if (!open) {
    return null;
  }

  return (
    <div
      ref={panelRef}
      role="menu"
      className={cx(
        'absolute top-full z-40 mt-1.5 min-w-48 animate-pop-in rounded-xl border border-line bg-surface p-1 shadow-pop',
        align === 'end' ? 'right-0' : 'left-0',
        className,
      )}
    >
      {children}
    </div>
  );
}

export function MenuItem({ icon, children, onClick, hint }) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onClick}
      className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] text-ink transition-colors hover:bg-raised"
    >
      <span className="text-ink-soft">{icon}</span>
      <span className="flex-1">{children}</span>
      {hint && <span className="text-xs text-ink-faint">{hint}</span>}
    </button>
  );
}

export { cx };
