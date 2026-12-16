import type { Component } from "vue";
import {
  AlignLeft,
  LetterCaseLower,
  LetterCaseUpper,
  Eraser,
  Filter,
  FlipVertical,
  List,
  Replace,
  SortAscending,
  SortDescending,
  Space,
} from "@vicons/tabler";
import { applyReplacementsResult } from "@/lib/replace";
import { splitText, type SplitDelimiter } from "@/lib/split";
import { useRulesStore } from "@/stores/rules";

export interface ToolConfig {
  delimiter?: SplitDelimiter;
  customRegex?: string;
  dedupe?: boolean;
  ignoreEmpty?: boolean;
  /** 按规则替换：选中的替换规则 id */
  ruleId?: string;
}

export type ToolRunResult = { ok: true; text: string } | { ok: false; error: string };

export type ToolCategory = "行处理" | "文本转换" | "分割与规则";

export interface GlobalTool {
  id: string;
  name: string;
  description: string;
  icon: Component;
  category: ToolCategory;
  /** 需要配置参数时置为 true，点击后弹出配置对话框 */
  needsConfig?: boolean;
  /** 默认不在悬浮工具栏显示，用户仍可在自定义菜单中开启 */
  defaultHidden?: boolean;
  run: (input: string, config?: ToolConfig) => ToolRunResult;
}

const lines = (input: string) => input.split(/\r\n?|\n/);
const join = (arr: string[]) => arr.join("\n");
const compare = (a: string, b: string) => a.localeCompare(b, "zh-Hans-CN");
const ok = (text: string): ToolRunResult => ({ ok: true, text });

/**
 * 全局文本工具注册表。
 * 新增工具只需在此追加一条：{ id, name, description, icon, run }
 * 工具作用于当前工作区：有选区则处理选区，否则处理全文；Ctrl+Z 可撤销。
 * 后续可扩展 OCR 等需要异步处理的工具（run 可返回 Promise）。
 */
export const tools: GlobalTool[] = [
  {
    id: "lines-sort-asc",
    name: "行排序 · 升序",
    description: "按字母顺序升序排列每一行",
    icon: SortAscending,
    category: "行处理",
    run: (i) => ok(join([...lines(i)].sort(compare))),
  },
  {
    id: "lines-sort-desc",
    name: "行排序 · 降序",
    description: "按字母顺序降序排列每一行",
    icon: SortDescending,
    category: "行处理",
    run: (i) => ok(join([...lines(i)].sort((a, b) => -compare(a, b)))),
  },
  {
    id: "lines-reverse",
    name: "反转行序",
    description: "把每一行的顺序颠倒",
    icon: FlipVertical,
    category: "行处理",
    run: (i) => ok(join([...lines(i)].reverse())),
  },
  {
    id: "lines-dedupe",
    name: "去重行",
    description: "删除重复的行（保留首次出现的位置）",
    icon: Filter,
    category: "行处理",
    run: (i) => ok(join([...new Set(lines(i))])),
  },
  {
    id: "lines-trim",
    name: "去除行首尾空格",
    description: "清理每一行两端的空白字符",
    icon: AlignLeft,
    category: "行处理",
    run: (i) => ok(join(lines(i).map((s) => s.trim()))),
  },
  {
    id: "lines-clean",
    name: "删除空行",
    description: "删除空白行",
    icon: Eraser,
    category: "行处理",
    run: (i) => ok(join(lines(i).filter((s) => s.trim() !== ""))),
  },
  {
    id: "text-remove-spaces-tabs",
    name: "去除空格和 Tab",
    description: "删除所有空格和 Tab，保留换行",
    icon: Space,
    category: "文本转换",
    run: (i) => ok(i.replace(/[^\S\r\n]/g, "")),
  },
  {
    id: "text-upper",
    name: "转大写",
    description: "全部转为大写字母",
    icon: LetterCaseUpper,
    category: "文本转换",
    run: (i) => ok(i.toUpperCase()),
  },
  {
    id: "text-lower",
    name: "转小写",
    description: "全部转为小写字母",
    icon: LetterCaseLower,
    category: "文本转换",
    run: (i) => ok(i.toLowerCase()),
  },
  {
    id: "split-list",
    name: "分割为列表",
    description: "按分隔符把文本拆成一行一条的列表",
    icon: List,
    category: "分割与规则",
    needsConfig: true,
    defaultHidden: true,
    run: (i, cfg) => {
      const r = splitText(i, {
        delimiter: cfg?.delimiter ?? "newline",
        customRegex: cfg?.customRegex,
        trim: true,
        ignoreEmpty: cfg?.ignoreEmpty ?? true,
        dedupe: cfg?.dedupe ?? false,
      });
      if (r.error) return { ok: false, error: r.error };
      return ok(r.items.join("\n"));
    },
  },
  {
    id: "apply-rule",
    name: "按规则替换",
    description: "把一条替换规则应用到当前文本（选区优先）",
    icon: Replace,
    category: "分割与规则",
    needsConfig: true,
    defaultHidden: true,
    run: (i, cfg) => {
      const rule = useRulesStore().rules.find((r) => r.id === cfg?.ruleId);
      if (!rule) return { ok: false, error: "请选择要应用的替换规则" };
      const result = applyReplacementsResult(
        i,
        rule.find,
        rule.replace,
        rule.isRegex,
        rule.matchCase,
      );
      return result.ok ? ok(result.text) : result;
    },
  },
];
