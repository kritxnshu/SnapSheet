import { createElement, useSyncExternalStore } from 'react';

// A tiny History API router; the app only has a handful of pages.
const listeners = new Set();

const notify = () => listeners.forEach((listener) => listener());

if (typeof window !== 'undefined') {
  window.addEventListener('popstate', notify);
}

const subscribe = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

const getLocationKey = () => `${window.location.pathname}${window.location.search}`;

export const navigate = (to, { replace = false } = {}) => {
  if (to === getLocationKey()) {
    return;
  }

  window.history[replace ? 'replaceState' : 'pushState']({}, '', to);
  notify();

  if (!replace) {
    window.scrollTo(0, 0);
  }
};

export const useLocation = () => {
  const key = useSyncExternalStore(subscribe, getLocationKey, () => '/');
  const [pathname, search = ''] = key.split('?');
  return { pathname, query: new URLSearchParams(search) };
};

export function Link({ to, onClick, children, ...props }) {
  return createElement(
    'a',
    {
      href: to,
      onClick: (event) => {
        onClick?.(event);

        if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
          return;
        }

        event.preventDefault();
        navigate(to);
      },
      ...props,
    },
    children,
  );
}
