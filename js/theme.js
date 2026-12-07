// Theme handling: light / dark / system, persisted in settings.
import { db } from './core/db.js';

const media = window.matchMedia('(prefers-color-scheme: dark)');

export function applyTheme() {
  const pref = db.settings().theme || 'light';
  const dark = pref === 'dark' || (pref === 'system' && media.matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
}

export function toggleTheme() {
  const dark = document.documentElement.dataset.theme === 'dark';
  db.saveSettings({ theme: dark ? 'light' : 'dark' });
  applyTheme();
}

media.addEventListener('change', applyTheme);
