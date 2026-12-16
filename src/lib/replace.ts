/** 查找替换共用的替换计算工具（编辑器面板与全局工具共用） */

export type ReplaceResult = { ok: true; text: string } | { ok: false; error: string };

export function escapeRegExp(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** 校验规则正则；合法时返回 null，非法时返回可展示错误 */
export function validateReplacePattern(find: string, isRegex: boolean): string | null {
  if (!find || !isRegex) return null;
  try {
    new RegExp(find, "g");
    return null;
  } catch {
    return "正则表达式无效";
  }
}

/** 计算单处替换的替换文本（正则模式支持 $1、$&、$$） */
export function computeReplacement(
  replace: string,
  isRegex: boolean,
  matchText: string,
  groups: string[],
): string {
  if (!isRegex) return replace;
  return replace.replace(/\$(\d+)|\$&|\$\$/g, (token, num: string | undefined) => {
    if (token === "$&") return matchText;
    if (token === "$$") return "$";
    if (num !== undefined) return groups[Number(num) - 1] ?? "";
    return token;
  });
}

/** 在字符串层面应用全部替换；出错时显式返回错误供调用方提示 */
export function applyReplacementsResult(
  text: string,
  find: string,
  replace: string,
  isRegex: boolean,
  matchCase: boolean,
): ReplaceResult {
  if (!find) return { ok: true, text };
  try {
    if (isRegex) {
      const flags = "g" + (matchCase ? "" : "i");
      const re = new RegExp(find, flags);
      return {
        ok: true,
        text: text.replace(re, (...args) => {
          const matchText = args[0] as string;
          const groups = args.slice(1, -2) as string[];
          return computeReplacement(replace, true, matchText, groups);
        }),
      };
    }
    if (matchCase) return { ok: true, text: text.split(find).join(replace) };
    const re = new RegExp(escapeRegExp(find), "gi");
    return { ok: true, text: text.replace(re, () => replace) };
  } catch {
    return { ok: false, error: "正则表达式无效" };
  }
}

/** 兼容仅需文本结果的旧调用；需要区分错误时使用 applyReplacementsResult */
export function applyReplacements(
  text: string,
  find: string,
  replace: string,
  isRegex: boolean,
  matchCase: boolean,
): string {
  const result = applyReplacementsResult(text, find, replace, isRegex, matchCase);
  return result.ok ? result.text : text;
}
