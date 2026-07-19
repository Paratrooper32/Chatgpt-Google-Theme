/* ==========================================================================
   Minimal New Tab — script.js
   Handles: search, shortcut grid rendering + management, settings modal,
   theming, and persistence via localStorage.
   ========================================================================== */

'use strict';

const STORAGE_KEY = 'minimalNewTab.settings.v1';

/** Default settings — used on first run and for "Reset to defaults". */
const DEFAULT_SETTINGS = {
  bgColor: '#ffffff',
  searchColor: '#16285f',
  accentColor: '#1a1a1a',
  bgImage: null, // data URL string, or null for solid color
  shortcuts: [
    { id: 'gmail', name: 'Mail', url: 'https://mail.google.com' },
    { id: 'drive', name: 'Drive', url: 'https://drive.google.com' },
    { id: 'youtube', name: 'YouTube', url: 'https://youtube.com' },
    { id: 'maps', name: 'Maps', url: 'https://maps.google.com' },
    { id: 'github', name: 'GitHub', url: 'https://github.com' },
  ],
};

/** A small deterministic color palette for auto-generated shortcut icons. */
const ICON_PALETTE = [
  '#4C6FFF', '#E1544B', '#2FB380', '#F2A93B',
  '#8C5CF2', '#2AAFC4', '#EA6BB2', '#6E7D97',
];

let settings = loadSettings();

/* ==========================================================================
   Persistence
   ========================================================================== */

function loadSettings() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_SETTINGS);
    const parsed = JSON.parse(raw);
    // Merge with defaults so newly-added fields don't break older saves.
    return { ...structuredClone(DEFAULT_SETTINGS), ...parsed };
  } catch (err) {
    console.warn('Failed to load settings, using defaults.', err);
    return structuredClone(DEFAULT_SETTINGS);
  }
}

function saveSettings() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch (err) {
    console.error('Failed to save settings.', err);
  }
}

/* ==========================================================================
   Theming — pushes settings values into CSS custom properties
   ========================================================================== */

function applyTheme() {
  const root = document.documentElement;
  root.style.setProperty('--bg-color', settings.bgColor);
  root.style.setProperty('--search-color', settings.searchColor);
  root.style.setProperty('--accent-color', settings.accentColor);
  root.style.setProperty(
    '--accent-muted',
    hexToRgba(settings.accentColor, 0.62)
  );
  root.style.setProperty(
    '--bg-image',
    settings.bgImage ? `url("${settings.bgImage}")` : 'none'
  );
}

/** Converts a hex color like #ffffff to an rgba() string with given alpha. */
function hexToRgba(hex, alpha) {
  const clean = hex.replace('#', '');
  const bigint = parseInt(clean.length === 3
    ? clean.split('').map((c) => c + c).join('')
    : clean, 16);
  const r = (bigint >> 16) & 255;
  const g = (bigint >> 8) & 255;
  const b = bigint & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/* ==========================================================================
   Search
   ========================================================================== */

function initSearch() {
  const form = document.getElementById('searchForm');
  const input = document.getElementById('searchInput');

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const query = input.value.trim();
    if (!query) return;

    // If it looks like a URL, navigate directly; otherwise search Google.
    if (isLikelyUrl(query)) {
      window.location.href = normalizeUrl(query);
    } else {
      window.location.href =
        'https://www.google.com/search?q=' + encodeURIComponent(query);
    }
  });

  // Autofocus for immediate typing, like Google's homepage.
  input.focus();
}

function isLikelyUrl(str) {
  return /^https?:\/\//i.test(str) || /^[^\s]+\.[a-z]{2,}([/?#].*)?$/i.test(str);
}

function normalizeUrl(str) {
  return /^https?:\/\//i.test(str) ? str : `https://${str}`;
}

/* ==========================================================================
   Shortcuts grid (main view)
   ========================================================================== */

function renderShortcuts() {
  const grid = document.getElementById('shortcutsGrid');
  grid.innerHTML = '';

  settings.shortcuts.forEach((shortcut) => {
    grid.appendChild(buildShortcutTile(shortcut));
  });

  grid.appendChild(buildAddTile());
}

function buildShortcutTile(shortcut) {
  const tile = document.createElement('a');
  tile.href = shortcut.url;
  tile.className = 'shortcut-tile';
  tile.title = shortcut.name;

  const iconWrap = document.createElement('div');
  iconWrap.className = 'shortcut-icon-wrap';

  const icon = document.createElement('div');
  icon.className = 'shortcut-icon';
  icon.style.background = colorForShortcut(shortcut);
  icon.textContent = (shortcut.name || '?').trim().charAt(0).toUpperCase();

  const removeBtn = document.createElement('button');
  removeBtn.className = 'shortcut-remove';
  removeBtn.type = 'button';
  removeBtn.setAttribute('aria-label', `Remove ${shortcut.name}`);
  removeBtn.textContent = '×';
  removeBtn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    removeShortcut(shortcut.id);
  });

  iconWrap.appendChild(icon);
  iconWrap.appendChild(removeBtn);

  const label = document.createElement('span');
  label.className = 'shortcut-label';
  label.textContent = shortcut.name;

  tile.appendChild(iconWrap);
  tile.appendChild(label);
  return tile;
}

function buildAddTile() {
  const tile = document.createElement('button');
  tile.type = 'button';
  tile.className = 'shortcut-tile add-tile';
  tile.title = 'Add a shortcut';

  const icon = document.createElement('div');
  icon.className = 'shortcut-icon';
  icon.textContent = '+';

  const label = document.createElement('span');
  label.className = 'shortcut-label';
  label.textContent = 'Add';

  tile.appendChild(icon);
  tile.appendChild(label);

  tile.addEventListener('click', openSettings);
  return tile;
}

/** Deterministic color per shortcut, based on a simple string hash. */
function colorForShortcut(shortcut) {
  const str = shortcut.id || shortcut.name || '';
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = str.charCodeAt(i) + ((hash << 5) - hash);
  }
  const index = Math.abs(hash) % ICON_PALETTE.length;
  return ICON_PALETTE[index];
}

function removeShortcut(id) {
  settings.shortcuts = settings.shortcuts.filter((s) => s.id !== id);
  saveSettings();
  renderShortcuts();
  renderShortcutManagerList();
}

function addShortcut(name, url) {
  const id = `sc_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  settings.shortcuts.push({ id, name, url: normalizeUrl(url) });
  saveSettings();
  renderShortcuts();
  renderShortcutManagerList();
}

/* ==========================================================================
   Settings modal
   ========================================================================== */

function initSettingsModal() {
  const overlay = document.getElementById('settingsOverlay');
  const settingsBtn = document.getElementById('settingsBtn');
  const closeBtn = document.getElementById('closeSettings');

  settingsBtn.addEventListener('click', openSettings);
  closeBtn.addEventListener('click', closeSettings);

  // Click outside modal content closes it.
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) closeSettings();
  });

  // Escape key closes it.
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && overlay.classList.contains('open')) {
      closeSettings();
    }
  });

  // Color pickers
  const bgColorInput = document.getElementById('bgColorInput');
  const searchColorInput = document.getElementById('searchColorInput');
  const accentColorInput = document.getElementById('accentColorInput');

  bgColorInput.value = settings.bgColor;
  searchColorInput.value = settings.searchColor;
  accentColorInput.value = settings.accentColor;

  bgColorInput.addEventListener('input', (e) => {
    settings.bgColor = e.target.value;
    applyTheme();
    saveSettings();
  });

  searchColorInput.addEventListener('input', (e) => {
    settings.searchColor = e.target.value;
    applyTheme();
    saveSettings();
  });

  accentColorInput.addEventListener('input', (e) => {
    settings.accentColor = e.target.value;
    applyTheme();
    saveSettings();
  });

  // Background image upload
  const bgImageInput = document.getElementById('bgImageInput');
  const clearBgImageBtn = document.getElementById('clearBgImage');

  bgImageInput.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      settings.bgImage = reader.result;
      applyTheme();
      saveSettings();
    };
    reader.readAsDataURL(file);
  });

  clearBgImageBtn.addEventListener('click', () => {
    settings.bgImage = null;
    bgImageInput.value = '';
    applyTheme();
    saveSettings();
  });

  // Add shortcut form
  const addForm = document.getElementById('addShortcutForm');
  addForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const nameInput = document.getElementById('newShortcutName');
    const urlInput = document.getElementById('newShortcutUrl');
    const name = nameInput.value.trim();
    const url = urlInput.value.trim();
    if (!name || !url) return;

    addShortcut(name, url);
    nameInput.value = '';
    urlInput.value = '';
    nameInput.focus();
  });

  // Reset button
  document.getElementById('resetSettings').addEventListener('click', () => {
    if (!confirm('Reset all settings and shortcuts to defaults?')) return;
    settings = structuredClone(DEFAULT_SETTINGS);
    saveSettings();
    applyTheme();
    renderShortcuts();
    renderShortcutManagerList();

    bgColorInput.value = settings.bgColor;
    searchColorInput.value = settings.searchColor;
    accentColorInput.value = settings.accentColor;
    bgImageInput.value = '';
  });

  renderShortcutManagerList();
}

function openSettings() {
  document.getElementById('settingsOverlay').classList.add('open');
  document.getElementById('settingsOverlay').setAttribute('aria-hidden', 'false');
}

function closeSettings() {
  document.getElementById('settingsOverlay').classList.remove('open');
  document.getElementById('settingsOverlay').setAttribute('aria-hidden', 'true');
}

/** Renders the editable list of shortcuts inside the settings modal. */
function renderShortcutManagerList() {
  const list = document.getElementById('shortcutList');
  list.innerHTML = '';

  if (settings.shortcuts.length === 0) {
    const empty = document.createElement('p');
    empty.style.fontSize = '13px';
    empty.style.color = 'rgba(255,255,255,0.5)';
    empty.textContent = 'No shortcuts yet — add one below.';
    list.appendChild(empty);
    return;
  }

  settings.shortcuts.forEach((shortcut) => {
    const row = document.createElement('div');
    row.className = 'shortcut-list-item';

    const info = document.createElement('div');
    info.className = 'sl-info';

    const name = document.createElement('div');
    name.className = 'sl-name';
    name.textContent = shortcut.name;

    const url = document.createElement('div');
    url.className = 'sl-url';
    url.textContent = shortcut.url;

    info.appendChild(name);
    info.appendChild(url);

    const removeBtn = document.createElement('button');
    removeBtn.type = 'button';
    removeBtn.textContent = 'Remove';
    removeBtn.addEventListener('click', () => removeShortcut(shortcut.id));

    row.appendChild(info);
    row.appendChild(removeBtn);
    list.appendChild(row);
  });
}

/* ==========================================================================
   Init
   ========================================================================== */

document.addEventListener('DOMContentLoaded', () => {
  applyTheme();
  renderShortcuts();
  initSearch();
  initSettingsModal();
});
