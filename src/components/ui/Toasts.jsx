import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertIcon, CheckIcon, CloseIcon, InfoIcon } from './icons';

const ToastContext = createContext(() => {});

const ICONS = {
  success: <CheckIcon size={16} className="text-ok" />,
  error: <AlertIcon size={16} className="text-danger" />,
  info: <InfoIcon size={16} className="text-ink-faint" />,
};

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const timers = useRef(new Map());

  const dismiss = useCallback((id) => {
    clearTimeout(timers.current.get(id));
    timers.current.delete(id);
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const show = useCallback((input) => {
    const toast = typeof input === 'string' ? { message: input } : input;
    const id = `${Date.now()}-${Math.random()}`;
    const duration = toast.duration ?? (toast.action ? 6000 : 3200);

    setToasts((current) => [...current.slice(-2), { tone: 'info', ...toast, id }]);
    timers.current.set(id, setTimeout(() => dismiss(id), duration));
    return id;
  }, [dismiss]);

  const value = useMemo(() => show, [show]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      {createPortal(
        <div
          aria-live="polite"
          className="pointer-events-none fixed inset-x-0 bottom-[max(1rem,env(safe-area-inset-bottom))] z-[60] flex flex-col items-center gap-2 px-4 max-lg:bottom-[calc(4.5rem+env(safe-area-inset-bottom))] lg:bottom-auto lg:left-auto lg:right-5 lg:top-[4.25rem] lg:items-end lg:px-0"
        >
          {toasts.map((toast) => (
            <div
              key={toast.id}
              role={toast.tone === 'error' ? 'alert' : 'status'}
              className="pointer-events-auto flex max-w-md animate-pop-in items-center gap-3 rounded-xl border border-line bg-surface py-2.5 pl-3.5 pr-2 text-[13px] text-ink shadow-pop"
            >
              {ICONS[toast.tone] ?? ICONS.info}
              <span className="min-w-0 flex-1 leading-5">{toast.message}</span>
              {toast.action && (
                <button
                  type="button"
                  onClick={() => {
                    toast.action.onClick();
                    dismiss(toast.id);
                  }}
                  className="rounded-md px-2 py-1 text-[13px] font-semibold text-accent hover:bg-accent-wash"
                >
                  {toast.action.label}
                </button>
              )}
              <button
                type="button"
                aria-label="Dismiss"
                onClick={() => dismiss(toast.id)}
                className="rounded-md p-1 text-ink-faint hover:bg-raised hover:text-ink"
              >
                <CloseIcon size={14} />
              </button>
            </div>
          ))}
        </div>,
        document.body,
      )}
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);
