import { useState, useEffect } from 'react';

export type AppTheme = 'light' | 'dark';

const THEME_KEY = 'mboafit_theme';

export function getStoredTheme(): AppTheme {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return 'light';
    const saved = window.localStorage.getItem(THEME_KEY);
    return saved === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export function applyThemeToDOM(theme: AppTheme) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (theme === 'dark') {
    root.classList.add('dark');
    root.setAttribute('data-theme', 'dark');
  } else {
    root.classList.remove('dark');
    root.setAttribute('data-theme', 'light');
  }
}

export function setStoredTheme(theme: AppTheme) {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(THEME_KEY, theme);
    }
  } catch {
    // Ignore storage access errors in restricted iframes
  }
  applyThemeToDOM(theme);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('themechange', { detail: theme }));
  }
}

export function useTheme() {
  const [theme, setThemeState] = useState<AppTheme>(() => getStoredTheme());

  useEffect(() => {
    applyThemeToDOM(theme);
  }, [theme]);

  useEffect(() => {
    const handler = (e: Event) => {
      const customEvent = e as CustomEvent<AppTheme>;
      if (customEvent.detail === 'dark' || customEvent.detail === 'light') {
        setThemeState(customEvent.detail);
      } else {
        setThemeState(getStoredTheme());
      }
    };
    window.addEventListener('themechange', handler);
    return () => window.removeEventListener('themechange', handler);
  }, []);

  const setTheme = (nextTheme: AppTheme) => {
    setStoredTheme(nextTheme);
    setThemeState(nextTheme);
  };

  const toggleTheme = () => {
    setTheme(theme === 'dark' ? 'light' : 'dark');
  };

  return {
    theme,
    isDark: theme === 'dark',
    setTheme,
    toggleTheme
  };
}
