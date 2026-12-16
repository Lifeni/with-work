import type { ReplaceRule, SortTemplate, StagingItem, TextTemplate, Workspace } from "@/types";
import { validateReplacePattern } from "./replace";
import { uid } from "./utils";
import { normalizeWorkspace } from "./workspaceMigration";

type ParseResult<T> = { ok: true; data: T } | { ok: false; error: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function nonEmptyString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function optionalString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value : undefined;
}

function parseArray<T>(
  raw: unknown,
  label: string,
  normalize: (value: unknown, index: number, usedIds: Set<string>) => T | null,
): ParseResult<T[]> {
  if (raw === undefined || raw === null) return { ok: true, data: [] };
  if (!Array.isArray(raw)) {
    return { ok: false, error: `${label}格式不正确：应为数组` };
  }

  const items: T[] = [];
  const usedIds = new Set<string>();
  for (const [index, value] of raw.entries()) {
    const item = normalize(value, index, usedIds);
    if (!item) return { ok: false, error: `${label}第 ${index + 1} 项格式不正确` };
    items.push(item);
  }
  return { ok: true, data: items };
}

function itemId(raw: Record<string, unknown>, usedIds: Set<string>): string {
  let id = nonEmptyString(raw.id) ?? uid();
  while (usedIds.has(id)) id = uid();
  usedIds.add(id);
  return id;
}

export function parseStagingItems(raw: unknown): ParseResult<StagingItem[]> {
  return parseArray(raw, "暂存区数据", (value, _index, usedIds) => {
    if (!isRecord(value)) return null;
    const text = typeof value.text === "string" ? value.text.trim() : "";
    if (!text) return null;
    return {
      id: itemId(value, usedIds),
      text,
      createdAt:
        typeof value.createdAt === "number" && Number.isFinite(value.createdAt)
          ? value.createdAt
          : Date.now(),
    };
  });
}

export function parseReplaceRuleItems(raw: unknown): ParseResult<ReplaceRule[]> {
  return parseArray(raw, "替换规则", (value, _index, usedIds) => {
    if (!isRecord(value)) return null;
    const find = typeof value.find === "string" ? value.find : "";
    if (!find) return null;
    if (value.isRegex === true && validateReplacePattern(find, true)) return null;
    return {
      id: itemId(value, usedIds),
      name: nonEmptyString(value.name) ?? (find.length > 12 ? `${find.slice(0, 12)}…` : find),
      find,
      replace: typeof value.replace === "string" ? value.replace : "",
      isRegex: value.isRegex === true,
      matchCase: value.matchCase === true,
    };
  });
}

export function parseSortTemplateItems(raw: unknown): ParseResult<SortTemplate[]> {
  return parseArray(raw, "排序模板", (value, _index, usedIds) => {
    if (!isRecord(value) || !Array.isArray(value.items)) return null;
    if (!value.items.every((item): item is string => typeof item === "string")) return null;
    const group = optionalString(value.group);
    return {
      id: itemId(value, usedIds),
      name: nonEmptyString(value.name) ?? "未命名排序模板",
      items: [...value.items],
      ...(group ? { group } : {}),
      ...(value.prefixMatch === undefined ? {} : { prefixMatch: value.prefixMatch === true }),
    };
  });
}

export function parseTextTemplateItems(raw: unknown): ParseResult<TextTemplate[]> {
  return parseArray(raw, "文本模板", (value, _index, usedIds) => {
    if (!isRecord(value) || typeof value.text !== "string") return null;
    const group = optionalString(value.group);
    return {
      id: itemId(value, usedIds),
      name: nonEmptyString(value.name) ?? "未命名文本模板",
      text: value.text,
      ...(group ? { group } : {}),
    };
  });
}

export function parseWorkspaceItems(raw: unknown): ParseResult<Workspace[]> {
  if (!Array.isArray(raw)) {
    return { ok: false, error: "工作区数据格式不正确：应为数组" };
  }
  const items: Workspace[] = [];
  const usedIds = new Set<string>();
  for (const [index, value] of raw.entries()) {
    const workspace = normalizeWorkspace(value);
    if (!workspace) return { ok: false, error: `工作区第 ${index + 1} 项格式不正确` };
    let id = workspace.id;
    while (usedIds.has(id)) id = uid();
    usedIds.add(id);
    items.push({ ...workspace, id });
  }
  return { ok: true, data: items };
}
