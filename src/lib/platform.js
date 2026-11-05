export const IS_MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

// Label for the primary shortcut modifier, e.g. "⌘Z" on Mac and "Ctrl+Z" elsewhere.
export const MOD = IS_MAC ? '⌘' : 'Ctrl+';

export const isTypingTarget = (target) =>
  Boolean(target?.closest?.('input, textarea, select, [contenteditable="true"]'));
