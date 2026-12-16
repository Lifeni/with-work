import { describe, expect, it } from "vitest";
import { EditorKeyCode, EditorKeyMod, matchesKeybinding } from "./keybindings";

function keydown(init: KeyboardEventInit) {
  return new KeyboardEvent("keydown", init);
}

describe("matchesKeybinding", () => {
  it("匹配 Ctrl/Cmd、Shift、Alt 与字母键的精确组合", () => {
    const binding = EditorKeyMod.CtrlCmd | EditorKeyMod.Shift | EditorKeyCode.KeyF;

    expect(matchesKeybinding(keydown({ key: "F", ctrlKey: true, shiftKey: true }), binding)).toBe(
      true,
    );
    expect(matchesKeybinding(keydown({ key: "f", metaKey: true, shiftKey: true }), binding)).toBe(
      true,
    );
  });

  it("修饰键多按或少按都不匹配", () => {
    const binding = EditorKeyMod.CtrlCmd | EditorKeyCode.KeyS;

    expect(matchesKeybinding(keydown({ key: "s", ctrlKey: true }), binding)).toBe(true);
    expect(matchesKeybinding(keydown({ key: "s", ctrlKey: true, shiftKey: true }), binding)).toBe(
      false,
    );
    expect(matchesKeybinding(keydown({ key: "s", ctrlKey: true, altKey: true }), binding)).toBe(
      false,
    );
    expect(matchesKeybinding(keydown({ key: "s" }), binding)).toBe(false);
  });

  it("未知键码不匹配", () => {
    expect(matchesKeybinding(keydown({ key: "k", ctrlKey: true }), EditorKeyMod.CtrlCmd)).toBe(
      false,
    );
  });

  it("优先按物理键位匹配，兼容非拉丁键盘布局", () => {
    const binding = EditorKeyMod.CtrlCmd | EditorKeyCode.KeyS;

    expect(matchesKeybinding(keydown({ key: "ы", code: "KeyS", ctrlKey: true }), binding)).toBe(
      true,
    );
    expect(matchesKeybinding(keydown({ key: "s", code: "KeyO", ctrlKey: true }), binding)).toBe(
      false,
    );
  });
});
