import type { BackupData, ReplaceRule, SortTemplate, TextTemplate, Workspace } from "@/types";
import { useWorkspaceStore } from "@/stores/workspace";
import { useStagingStore } from "@/stores/staging";
import { useRulesStore } from "@/stores/rules";
import { useTemplatesStore } from "@/stores/templates";
import { useTextTemplatesStore } from "@/stores/textTemplates";
import { useRandomStore } from "@/stores/random";
import { useScheduleStore } from "@/stores/schedule";
import { useSettingsStore } from "@/stores/settings";
import { clearPersistedState } from "@/stores/persist";
import { clearRecentFileHistory, clearWorkspaceFileBindings } from "@/lib/recentFiles";
import { normalizeWorkspaces } from "./workspaceMigration";
import { normalizeRandomState } from "./randomState";
import { normalizeScheduleState } from "./scheduleState";
import { normalizeSettings } from "./settingsMigration";
import { downloadText, sanitizeFileName } from "./utils";
import { applyTheme } from "./theme";
import { DEFAULT_HIDDEN_TEXT_TOOL_IDS } from "@/tools/toolbarVisibility";
import {
  parseReplaceRuleItems,
  parseSortTemplateItems,
  parseStagingItems,
  parseTextTemplateItems,
  parseWorkspaceItems,
} from "./importValidation";

export function collectBackup(): BackupData {
  const wsStore = useWorkspaceStore();
  const activeWs = wsStore.workspaces.find((w) => w.id === wsStore.activeId);
  const settings = useSettingsStore();
  return {
    app: "with-work",
    version: 7,
    exportedAt: new Date().toISOString(),
    workspaces: wsStore.workspaces,
    staging: useStagingStore().items,
    rules: useRulesStore().rules,
    templates: useTemplatesStore().templates,
    textTemplates: useTextTemplatesStore().templates,
    random: useRandomStore().snapshot(),
    schedule: useScheduleStore().snapshot(),
    settings: {
      theme: settings.theme,
      fontSize: settings.fontSize,
      wordWrap: settings.wordWrap,
      editorFontFamily: settings.editorFontFamily,
      stagingWidth: settings.stagingWidth,
      editorSplit: settings.editorSplit,
      stagingTemplateHeight: settings.stagingTemplateHeight,
      hiddenEditorToolbarItems: settings.hiddenEditorToolbarItems,
      hiddenTextToolIds: settings.hiddenTextToolIds,
    },
    diff: { left: activeWs?.left ?? "", right: activeWs?.right ?? "" },
  };
}

export function exportBackup() {
  const d = collectBackup();
  downloadText(
    `with-work-backup-${new Date().toISOString().slice(0, 10)}.json`,
    JSON.stringify(d, null, 2),
    "application/json",
  );
}

export function parseBackup(
  raw: string,
): { ok: true; data: BackupData } | { ok: false; error: string } {
  try {
    const d: unknown = JSON.parse(raw);
    if (!d || typeof d !== "object" || (d as BackupData).app !== "with-work") {
      return { ok: false, error: "文件格式不正确：不是 with-work 的备份文件" };
    }
    const data = d as BackupData;
    const version = data.version as unknown;
    if (typeof version !== "number") {
      return { ok: false, error: "备份文件已损坏：缺少有效的版本号" };
    }
    if (
      version !== 1 &&
      version !== 2 &&
      version !== 3 &&
      version !== 4 &&
      version !== 5 &&
      version !== 6 &&
      version !== 7
    ) {
      return { ok: false, error: `不支持的备份版本：${version}` };
    }
    const rawDiff = (data.diff ?? {}) as Partial<BackupData["diff"]>;
    const workspaces = parseWorkspaceItems(data.workspaces);
    const staging = parseStagingItems(data.staging);
    const rules = parseReplaceRuleItems(data.rules);
    const templates = parseSortTemplateItems(data.templates);
    const textTemplates = parseTextTemplateItems(data.textTemplates);
    if (!workspaces.ok) return { ok: false, error: `文件格式不正确：${workspaces.error}` };
    if (!staging.ok) return staging;
    if (!rules.ok) return rules;
    if (!templates.ok) return templates;
    if (!textTemplates.ok) return textTemplates;

    // 旧版备份缺少模板字段，兼容补空；工作区统一走迁移清洗（旧单栏 content → 左栏）。
    // 保留源版本号：applyBackup 需要据此判断是否用 diff 兜底（仅 v1/v2 需要）。
    return {
      ok: true,
      data: {
        ...data,
        version,
        workspaces: workspaces.data,
        staging: staging.data,
        rules: rules.data,
        templates: templates.data,
        textTemplates: textTemplates.data,
        random: normalizeRandomState(data.random),
        schedule: normalizeScheduleState(data.schedule),
        // 设置逐字段校验（类型不对回落默认值），theme 缺失时为「跟随系统」，
        // 否则 applyTheme 会把界面强制成浅色
        settings: normalizeSettings(data.settings),
        diff: { left: rawDiff.left ?? "", right: rawDiff.right ?? "" },
      },
    };
  } catch {
    return { ok: false, error: "JSON 解析失败，文件可能已损坏" };
  }
}

export async function applyBackup(d: BackupData) {
  // parseBackup 已归一化过一次；这里再跑一次是幂等的防御（applyBackup 也可能被直接调用），
  // 保证无论调用路径如何，写入 store 的都是当前结构的工作区。
  useWorkspaceStore().replaceAll(normalizeWorkspaces(d.workspaces));
  useStagingStore().replaceAll(d.staging);
  useRulesStore().replaceAll(d.rules);
  useTemplatesStore().replaceAll(d.templates);
  useTextTemplatesStore().replaceAll(d.textTemplates);
  useRandomStore().replaceAll(d.random ?? normalizeRandomState(undefined));
  useScheduleStore().replaceAll(d.schedule ?? normalizeScheduleState(undefined));
  const settings = normalizeSettings(d.settings);
  useSettingsStore().replaceAll({
    ...settings,
    hiddenEditorToolbarItems: settings.hiddenEditorToolbarItems ?? [],
    hiddenTextToolIds: settings.hiddenTextToolIds ?? [...DEFAULT_HIDDEN_TEXT_TOOL_IDS],
  });
  // v1/v2 备份的工作区只有单栏 content，双栏内容只存在于 diff 里，需要回填；
  // v3+ 的工作区本身已带 left/right，diff 只是导出时那个工作区的快照，
  // 无条件回填会把「另一个工作区」的内容覆盖到恢复后的首个工作区上。
  // 因此只填补「空栏」：既不覆盖迁移出来的内容，也尽量把 diff 里的数据捞回来。
  // 已知边界：备份未记录导出时的 activeId，恢复后 activeId 固定为首个工作区，
  // 所以 diff 的归属只能按下标猜测（多工作区的 v1/v2 备份存在错归可能，且只填空栏、不覆盖）。
  const diff = d.diff ?? { left: "", right: "" };
  const wsStore = useWorkspaceStore();
  const target = wsStore.workspaces.find((w) => w.id === wsStore.activeId);
  if (d.version < 3 && target) {
    if (!target.left && diff.left) wsStore.setLeft(target.id, diff.left);
    if (!target.right && diff.right) wsStore.setRight(target.id, diff.right);
  }
  await clearWorkspaceFileBindings();
  applyTheme(settings.theme);
}

export function exportRules() {
  downloadText(
    "with-work-rules.json",
    JSON.stringify(useRulesStore().rules, null, 2),
    "application/json",
  );
}

export function parseRules(
  raw: string,
): { ok: true; rules: ReplaceRule[] } | { ok: false; error: string } {
  try {
    const d: unknown = JSON.parse(raw);
    const result = parseReplaceRuleItems(d);
    return result.ok
      ? { ok: true, rules: result.data }
      : { ok: false, error: `文件格式不正确：${result.error}` };
  } catch {
    return { ok: false, error: "JSON 解析失败，文件可能已损坏" };
  }
}

export function exportTemplates() {
  downloadText(
    "with-work-templates.json",
    JSON.stringify(useTemplatesStore().templates, null, 2),
    "application/json",
  );
}

export function parseTemplates(
  raw: string,
): { ok: true; templates: SortTemplate[] } | { ok: false; error: string } {
  try {
    const d: unknown = JSON.parse(raw);
    const result = parseSortTemplateItems(d);
    return result.ok
      ? { ok: true, templates: result.data }
      : { ok: false, error: `文件格式不正确：${result.error}` };
  } catch {
    return { ok: false, error: "JSON 解析失败，文件可能已损坏" };
  }
}

export function exportTextTemplates() {
  downloadText(
    "with-work-text-templates.json",
    JSON.stringify(useTextTemplatesStore().templates, null, 2),
    "application/json",
  );
}

export function parseTextTemplates(
  raw: string,
): { ok: true; templates: TextTemplate[] } | { ok: false; error: string } {
  try {
    const d: unknown = JSON.parse(raw);
    const result = parseTextTemplateItems(d);
    return result.ok
      ? { ok: true, templates: result.data }
      : { ok: false, error: `文件格式不正确：${result.error}` };
  } catch {
    return { ok: false, error: "JSON 解析失败，文件可能已损坏" };
  }
}

/** 双栏导出时的分栏分隔线 */
const EXPORT_SEPARATOR = "===== with-work split =====";

/** 工作区导出为纯文本：只有右栏时直接取右栏，双栏时用分隔线拼接，便于一眼对照 */
export function workspaceExportText(ws: Workspace): string {
  const left = ws.left ?? "";
  const right = ws.right ?? "";
  if (!left) return right;
  if (!right) return left;
  return `${left}\n\n${EXPORT_SEPARATOR}\n\n${right}`;
}

export function exportCurrentWorkspace() {
  const s = useWorkspaceStore();
  const ws: Workspace | undefined = s.workspaces.find((w) => w.id === s.activeId);
  if (!ws) return;
  downloadText(`${sanitizeFileName(ws.name)}.txt`, workspaceExportText(ws));
}

/**
 * 清除本地保存的全部数据（含内置数据标记，使内置规则/模板在下次启动时重新注入）。
 * 同时停写并清空 IndexedDB，避免内存中的旧状态被写回——因此调用方必须在清空后
 * 立即刷新页面（`clearAllData` 即如此）；页面重载单独拆出只是为了便于测试验证清理结果。
 */
export async function clearAllStoredData(): Promise<boolean> {
  // 先清文件句柄分表；即使这一步失败，核心状态与 localStorage 仍完整保留。
  const [recentCleared, bindingsCleared] = await Promise.all([
    clearRecentFileHistory(),
    clearWorkspaceFileBindings(),
  ]);
  if (!recentCleared || !bindingsCleared) return false;
  // 最后停写并清空核心状态，避免旧内容在清空后落盘。
  return clearPersistedState();
}

export async function clearAllData(): Promise<boolean> {
  if (!(await clearAllStoredData())) return false;
  location.reload();
  return true;
}
