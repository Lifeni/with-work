import { ArrowsShuffle, ChartPie, ListNumbers, Trophy } from "@vicons/tabler";
import type { Component } from "vue";
import type { RandomToolId } from "@/types";

export interface RandomToolDefinition {
  id: RandomToolId;
  name: string;
  description: string;
  path: string;
  routeName: string;
  icon: Component;
}

export const RANDOM_TOOLS: readonly RandomToolDefinition[] = [
  {
    id: "wheel",
    name: "随机转盘",
    description: "输入候选项，转盘会等概率抽出一个结果。",
    path: "/random/wheel",
    routeName: "random-wheel",
    icon: ChartPie,
  },
  {
    id: "numbers",
    name: "随机数字",
    description: "生成指定范围的随机整数，也可以快捷掷骰子或抛硬币。",
    path: "/random/numbers",
    routeName: "random-numbers",
    icon: ListNumbers,
  },
  {
    id: "pick",
    name: "随机抽签",
    description: "从名单中抽取一个或多个结果，可选抽中后移出。",
    path: "/random/pick",
    routeName: "random-pick",
    icon: Trophy,
  },
  {
    id: "shuffle",
    name: "洗牌分组",
    description: "随机打乱顺序，或把列表均衡分成若干组。",
    path: "/random/shuffle",
    routeName: "random-shuffle",
    icon: ArrowsShuffle,
  },
];

export function parseLines(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

export function parseUniqueLines(text: string): string[] {
  return [...new Set(parseLines(text))];
}

export function parseIntegerValue(value: string): number | null {
  const trimmed = value.trim();
  if (!/^-?\d+$/.test(trimmed)) return null;
  const parsed = Number(trimmed);
  return Number.isSafeInteger(parsed) ? parsed : null;
}

export function sameStringList(first: readonly string[], second: readonly string[]): boolean {
  return first.length === second.length && first.every((value, index) => value === second[index]);
}
