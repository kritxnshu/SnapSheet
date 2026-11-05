import { useCallback, useEffect, useState } from 'react';

const STORAGE_KEY = 'snapsheet-theme';

const readTheme = () => (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');

const applyTheme = (theme) => {
  document.documentElement.dataset.theme = theme;
  document.querySelectorAll('meta[name="theme-color"]').forEach((meta) => {
    meta.setAttribute('content', theme === 'dark' ? '#0e0f12' : '#ecedf0');
  });
};

export const useTheme = () => {
  const [theme, setThemeState] = useState(readTheme);

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = (event) => {
      let stored = null;

      try {
        stored = localStorage.getItem(STORAGE_KEY);
      } catch {
        stored = null;
      }

      if (!stored) {
        const next = event.matches ? 'dark' : 'light';
        applyTheme(next);
        setThemeState(next);
      }
    };

    media.addEventListener('change', handleChange);
    return () => media.removeEventListener('change', handleChange);
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((current) => {
      const next = current === 'dark' ? 'light' : 'dark';
      applyTheme(next);

      try {
        localStorage.setItem(STORAGE_KEY, next);
        localStorage.removeItem('printgrid-theme');
      } catch {
        // Private mode: the theme still applies for this visit.
      }

      return next;
    });
  }, []);

  return { theme, toggleTheme };
};
