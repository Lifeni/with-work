export const EditorKeyMod = {
  CtrlCmd: 2048,
  Shift: 1024,
  Alt: 512,
} as const;

export const EditorKeyCode = {
  KeyF: 1,
  KeyH: 2,
  KeyS: 3,
  KeyU: 4,
  KeyJ: 5,
  KeyR: 6,
  KeyT: 7,
} as const;

const KEY_NAMES: Record<number, string> = {
  [EditorKeyCode.KeyF]: "f",
  [EditorKeyCode.KeyH]: "h",
  [EditorKeyCode.KeyS]: "s",
  [EditorKeyCode.KeyU]: "u",
  [EditorKeyCode.KeyJ]: "j",
  [EditorKeyCode.KeyR]: "r",
  [EditorKeyCode.KeyT]: "t",
};

const KEY_CODES: Record<number, string> = {
  [EditorKeyCode.KeyF]: "KeyF",
  [EditorKeyCode.KeyH]: "KeyH",
  [EditorKeyCode.KeyS]: "KeyS",
  [EditorKeyCode.KeyU]: "KeyU",
  [EditorKeyCode.KeyJ]: "KeyJ",
  [EditorKeyCode.KeyR]: "KeyR",
  [EditorKeyCode.KeyT]: "KeyT",
};

export function matchesKeybinding(event: KeyboardEvent, keybinding: number): boolean {
  const wantsCtrl = Boolean(keybinding & EditorKeyMod.CtrlCmd);
  const wantsShift = Boolean(keybinding & EditorKeyMod.Shift);
  const wantsAlt = Boolean(keybinding & EditorKeyMod.Alt);
  if ((event.ctrlKey || event.metaKey) !== wantsCtrl) return false;
  if (event.shiftKey !== wantsShift || event.altKey !== wantsAlt) return false;

  const keyCode = keybinding & 0xff;
  const name = KEY_NAMES[keyCode];
  const code = KEY_CODES[keyCode];
  if (!name || !code) return false;
  return event.code ? event.code === code : event.key.toLowerCase() === name;
}
