import type {
  RandomGroupMode,
  RandomHistoryEntry,
  RandomNumberSort,
  RandomShuffleMode,
  RandomState,
  RandomToolId,
} from "@/types";

export const RANDOM_HISTORY_LIMIT = 50;
export const RANDOM_LIST_LIMIT = 200;
export const RANDOM_WHEEL_OPTION_LIMIT = 24;
const RANDOM_TOOL_IDS: readonly RandomToolId[] = ["wheel", "numbers", "pick", "shuffle"];

export function createDefaultRandomState(): RandomState {
  return {
    wheelOptions: ["火锅", "烧烤", "日料", "面条", "轻食"],
    wheelRemovePicked: false,
    wheelPicked: [],
    numberMin: 1,
    numberMax: 100,
    numberCount: 1,
    numberUnique: true,
    numberSort: "none",
    pickNames: ["选手 1", "选手 2", "选手 3", "选手 4", "选手 5", "选手 6"],
    pickCount: 1,
    pickRemovePicked: false,
    pickPicked: [],
    shuffleItems: ["任务 A", "任务 B", "任务 C", "任务 D", "任务 E", "任务 F"],
    shuffleMode: "shuffle",
    shuffleGroupMode: "count",
    shuffleGroupValue: 2,
    history: [],
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function stringList(
  value: unknown,
  fallback: readonly string[],
  limit: number,
  unique = false,
): string[] {
  if (!Array.isArray(value)) return [...fallback];
  const result: string[] = [];
  const seen = new Set<string>();
  for (const item of value) {
    if (typeof item !== "string") continue;
    const text = item.trim();
    if (!text) continue;
    if (unique) {
      if (seen.has(text)) continue;
      seen.add(text);
    }
    result.push(text);
    if (result.length >= limit) break;
  }
  return result;
}

function integerInRange(value: unknown, fallback: number, min: number, max: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, Math.trunc(value)));
}

function booleanValue(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function sortValue(value: unknown, fallback: RandomNumberSort): RandomNumberSort {
  return value === "asc" || value === "desc" || value === "none" ? value : fallback;
}

function shuffleModeValue(value: unknown, fallback: RandomShuffleMode): RandomShuffleMode {
  return value === "shuffle" || value === "groups" ? value : fallback;
}

function groupModeValue(value: unknown, fallback: RandomGroupMode): RandomGroupMode {
  return value === "count" || value === "size" ? value : fallback;
}

function normalizeHistoryEntry(raw: unknown, index: number): RandomHistoryEntry | null {
  if (!isRecord(raw)) return null;
  const tool = raw.tool;
  if (typeof tool !== "string" || !RANDOM_TOOL_IDS.includes(tool as RandomToolId)) return null;
  const summary = typeof raw.summary === "string" ? raw.summary.trim() : "";
  if (!summary) return null;
  const createdAt =
    typeof raw.createdAt === "number" && Number.isFinite(raw.createdAt)
      ? raw.createdAt
      : Date.now();
  const id =
    typeof raw.id === "string" && raw.id.trim()
      ? raw.id.trim()
      : `random-history-${createdAt}-${index}`;
  return { id, tool: tool as RandomToolId, summary, createdAt };
}

export function normalizeRandomState(raw?: unknown): RandomState {
  const defaults = createDefaultRandomState();
  const data = isRecord(raw) ? raw : {};
  const wheelOptions = stringList(
    data.wheelOptions,
    defaults.wheelOptions,
    RANDOM_WHEEL_OPTION_LIMIT,
    true,
  );
  const pickNames = stringList(data.pickNames, defaults.pickNames, RANDOM_LIST_LIMIT, true);
  const wheelPicked = stringList(data.wheelPicked, [], RANDOM_WHEEL_OPTION_LIMIT, true).filter(
    (item) => wheelOptions.includes(item),
  );
  const pickPicked = stringList(data.pickPicked, [], RANDOM_LIST_LIMIT, true).filter((item) =>
    pickNames.includes(item),
  );
  const numberMin = integerInRange(
    data.numberMin,
    defaults.numberMin,
    Number.MIN_SAFE_INTEGER,
    Number.MAX_SAFE_INTEGER,
  );
  const numberMax = Math.max(
    numberMin,
    integerInRange(
      data.numberMax,
      defaults.numberMax,
      Number.MIN_SAFE_INTEGER,
      Number.MAX_SAFE_INTEGER,
    ),
  );
  const history: RandomHistoryEntry[] = [];
  const usedHistoryIds = new Set<string>();
  if (Array.isArray(data.history)) {
    for (const item of data.history) {
      const entry = normalizeHistoryEntry(item, history.length);
      if (!entry) continue;
      let id = entry.id;
      let suffix = history.length;
      while (usedHistoryIds.has(id)) {
        id = `random-history-${entry.createdAt}-${suffix++}`;
      }
      usedHistoryIds.add(id);
      history.push(id === entry.id ? entry : { ...entry, id });
      if (history.length >= RANDOM_HISTORY_LIMIT) break;
    }
  }

  return {
    wheelOptions,
    wheelRemovePicked: booleanValue(data.wheelRemovePicked, defaults.wheelRemovePicked),
    wheelPicked,
    numberMin,
    numberMax,
    numberCount: integerInRange(data.numberCount, defaults.numberCount, 1, 100),
    numberUnique: booleanValue(data.numberUnique, defaults.numberUnique),
    numberSort: sortValue(data.numberSort, defaults.numberSort),
    pickNames,
    pickCount: integerInRange(data.pickCount, defaults.pickCount, 1, 100),
    pickRemovePicked: booleanValue(data.pickRemovePicked, defaults.pickRemovePicked),
    pickPicked,
    shuffleItems: stringList(data.shuffleItems, defaults.shuffleItems, RANDOM_LIST_LIMIT),
    shuffleMode: shuffleModeValue(data.shuffleMode, defaults.shuffleMode),
    shuffleGroupMode: groupModeValue(data.shuffleGroupMode, defaults.shuffleGroupMode),
    shuffleGroupValue: integerInRange(data.shuffleGroupValue, defaults.shuffleGroupValue, 1, 1000),
    history,
  };
}
