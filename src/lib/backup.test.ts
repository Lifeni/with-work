import { beforeEach, describe, expect, it } from "vitest";

import {
  applyBackup,
  clearAllStoredData,
  collectBackup,
  parseBackup,
  parseRules,
  parseTemplates,
  parseTextTemplates,
  workspaceExportText,
} from "./backup";
import { SEEDED_KEY } from "./storageKeys";
import { seedDefaultData } from "./defaultData";
import { useRulesStore } from "@/stores/rules";
import { useSettingsStore } from "@/stores/settings";
import { useStagingStore } from "@/stores/staging";
import { useTemplatesStore } from "@/stores/templates";
import { useTextTemplatesStore } from "@/stores/textTemplates";
import { useWorkspaceStore } from "@/stores/workspace";
import { useRandomStore } from "@/stores/random";
import { useScheduleStore } from "@/stores/schedule";
import { workspaceFileBindings } from "@/lib/recentFiles";
import { createDefaultRandomState } from "@/lib/randomState";
import { createDefaultScheduleState } from "@/lib/scheduleState";

// 每个用例前重置所有 store，避免 persist 恢复的旧状态串扰
beforeEach(() => {
  localStorage.clear();
  useWorkspaceStore().replaceAll([]);
  useStagingStore().replaceAll([]);
  useRulesStore().replaceAll([]);
  useTemplatesStore().replaceAll([]);
  useTextTemplatesStore().replaceAll([]);
  useRandomStore().replaceAll(createDefaultRandomState());
  useScheduleStore().replaceAll(createDefaultScheduleState());
});

const BASE_BACKUP = {
  app: "with-work",
  exportedAt: "2026-08-15T00:00:00.000Z",
  workspaces: [],
  staging: [],
  rules: [],
  settings: {},
  diff: { left: "", right: "" },
  list: { source: "", reference: "", compare: "" },
};

describe("parseBackup", () => {
  it("接受 v3 备份并保留 textTemplates，升级到最新版本", () => {
    const d = {
      ...BASE_BACKUP,
      version: 3,
      templates: [],
      textTemplates: [{ id: "1", name: "t", text: "x" }],
    };
    const r = parseBackup(JSON.stringify(d));
    expect(r.ok).toBe(true);
    if (r.ok) {
      // 保留源版本号：applyBackup 需要据此判断旧版才用 diff 兜底
      expect(r.data.version).toBe(3);
      expect(r.data.textTemplates).toHaveLength(1);
      expect(r.data.textTemplates[0].text).toBe("x");
    }
  });

  it("兼容 v2 备份并补空 textTemplates", () => {
    const d = { ...BASE_BACKUP, version: 2, templates: [] };
    const r = parseBackup(JSON.stringify(d));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.data.version).toBe(2);
      expect(r.data.textTemplates).toEqual([]);
    }
  });

  it("兼容 v1 备份并补空模板字段", () => {
    const d = { ...BASE_BACKUP, version: 1 };
    delete (d as Record<string, unknown>).templates;
    const r = parseBackup(JSON.stringify(d));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.data.version).toBe(1);
      expect(r.data.templates).toEqual([]);
      expect(r.data.textTemplates).toEqual([]);
    }
  });

  it("接受最新 v7 备份并兼容 v6 备份", () => {
    const latest = { ...BASE_BACKUP, version: 7, templates: [], textTemplates: [] };
    const latestResult = parseBackup(JSON.stringify(latest));
    expect(latestResult.ok).toBe(true);
    if (latestResult.ok) expect(latestResult.data.version).toBe(7);

    const legacy = { ...BASE_BACKUP, version: 6, templates: [], textTemplates: [] };
    const legacyResult = parseBackup(JSON.stringify(legacy));
    expect(legacyResult.ok).toBe(true);
    if (legacyResult.ok) expect(legacyResult.data.version).toBe(6);
  });

  it("拒绝未来版本备份", () => {
    const d = { ...BASE_BACKUP, version: 8, templates: [], textTemplates: [] };
    const r = parseBackup(JSON.stringify(d));
    expect(r.ok).toBe(false);
  });

  it("非 with-work 文件被拒绝", () => {
    const r = parseBackup(JSON.stringify({ app: "other", version: 3 }));
    expect(r.ok).toBe(false);
  });

  it("损坏的 JSON 被拒绝", () => {
    expect(parseBackup("{oops").ok).toBe(false);
  });

  it("不支持的版本被拒绝", () => {
    const d = { ...BASE_BACKUP, version: 99 };
    expect(parseBackup(JSON.stringify(d)).ok).toBe(false);
  });
});

describe("collectBackup", () => {
  it("收集全部数据且版本为 7", () => {
    useWorkspaceStore().createWorkspace();
    useStagingStore().add("hello");
    useRulesStore().addRule({
      id: "r1",
      name: "规则",
      find: "a",
      replace: "b",
      isRegex: false,
      matchCase: false,
    });
    useTemplatesStore().addTemplate({ id: "t1", name: "模板", items: ["x"] });
    useTextTemplatesStore().addTemplate({ id: "tt1", name: "文本", text: "hi" });

    const d = collectBackup();
    expect(d.app).toBe("with-work");
    expect(d.version).toBe(7);
    expect(d.workspaces).toHaveLength(1);
    expect(d.workspaces[0].name).toBe("工作区 1");
    expect(d.staging).toHaveLength(1);
    expect(d.staging[0].text).toBe("hello");
    expect(d.rules).toHaveLength(1);
    expect(d.rules[0].name).toBe("规则");
    expect(d.templates).toHaveLength(1);
    expect(d.textTemplates).toHaveLength(1);
    expect(d.random?.numberMax).toBe(100);
    expect(d.schedule).toEqual({ events: [], tasks: [] });
    expect(d.settings).toHaveProperty("theme");
    expect(d.exportedAt).toBeTruthy();
  });

  it("备份并恢复工具栏显隐设置", async () => {
    useSettingsStore().setHiddenEditorToolbarItems(["replace-rules", "sort-manage"]);
    useSettingsStore().setHiddenTextToolIds(["lines-dedupe", "text-upper"]);

    const d = collectBackup();
    expect(d.settings.hiddenEditorToolbarItems).toEqual(["replace-rules", "sort-manage"]);
    expect(d.settings.hiddenTextToolIds).toEqual(["lines-dedupe", "text-upper"]);

    useSettingsStore().setHiddenEditorToolbarItems([]);
    useSettingsStore().setHiddenTextToolIds([]);
    await applyBackup(d);
    expect(useSettingsStore().hiddenEditorToolbarItems).toEqual(["replace-rules", "sort-manage"]);
    expect(useSettingsStore().hiddenTextToolIds).toEqual(["lines-dedupe", "text-upper"]);
  });

  it("备份并恢复随机工具设置与历史", async () => {
    const randomStore = useRandomStore();
    randomStore.setWheelOptions(["甲", "乙"]);
    randomStore.numberMax = 88;
    randomStore.addHistory("numbers", "生成：88");

    const backup = collectBackup();
    expect(backup.version).toBe(7);
    expect(backup.random?.wheelOptions).toEqual(["甲", "乙"]);

    randomStore.replaceAll(createDefaultRandomState());
    await applyBackup(backup);
    expect(useRandomStore().wheelOptions).toEqual(["甲", "乙"]);
    expect(useRandomStore().numberMax).toBe(88);
    expect(useRandomStore().history[0]?.summary).toBe("生成：88");
  });

  it("备份并恢复日程与任务", async () => {
    const scheduleStore = useScheduleStore();
    scheduleStore.addEvent({
      title: "项目周会",
      date: "2026-12-18",
      startTime: "09:30",
      endTime: "10:30",
      note: "会议室 A",
    });
    scheduleStore.addTask({
      title: "整理周报",
      dueDate: "2026-12-19",
      priority: "high",
    });

    const backup = collectBackup();
    expect(backup.version).toBe(7);
    expect(backup.schedule?.events[0]?.title).toBe("项目周会");
    expect(backup.schedule?.tasks[0]?.priority).toBe("high");

    scheduleStore.replaceAll(createDefaultScheduleState());
    await applyBackup(backup);
    expect(useScheduleStore().events[0]).toMatchObject({
      title: "项目周会",
      date: "2026-12-18",
      startTime: "09:30",
      endTime: "10:30",
      note: "会议室 A",
    });
    expect(useScheduleStore().tasks[0]).toMatchObject({
      title: "整理周报",
      dueDate: "2026-12-19",
      priority: "high",
      completed: false,
    });
  });

  it("diff 反映当前激活工作区的左右内容", () => {
    const id = useWorkspaceStore().createWorkspace();
    useWorkspaceStore().setLeft(id, "左");
    useWorkspaceStore().setRight(id, "右");
    const d = collectBackup();
    expect(d.diff).toEqual({ left: "左", right: "右" });
  });

  it("设置包含暂存区模板高度（备份不再丢该设置）", () => {
    useSettingsStore().setStagingTemplateHeight(300);
    expect(collectBackup().settings.stagingTemplateHeight).toBe(300);
  });

  it("不再写入已废弃的 list 字段", () => {
    useWorkspaceStore().createWorkspace();
    expect(collectBackup()).not.toHaveProperty("list");
  });

  it("仍能读取含废弃 list 字段的旧备份", () => {
    const r = parseBackup(JSON.stringify({ ...BASE_BACKUP, version: 3, templates: [] }));
    expect(r.ok).toBe(true);
  });

  it("宽容处理缺字段的备份：补默认值而不是让恢复流程抛错", async () => {
    const r = parseBackup(JSON.stringify({ app: "with-work", version: 5, workspaces: [] }));
    expect(r.ok).toBe(true);
    if (!r.ok) return;

    expect(r.data.staging).toEqual([]);
    expect(r.data.rules).toEqual([]);
    expect(r.data.templates).toEqual([]);
    expect(r.data.textTemplates).toEqual([]);
    expect(r.data.random?.numberMax).toBe(100);
    expect(r.data.schedule).toEqual({ events: [], tasks: [] });
    // 设置会逐字段补齐为完整默认值（theme 缺失时跟随系统，而不是被强制浅色）
    expect(r.data.settings.theme).toBe("system");
    expect(r.data.settings.fontSize).toBe(14);
    expect(r.data.diff).toEqual({ left: "", right: "" });
    await expect(applyBackup(r.data)).resolves.toBeUndefined();
  });

  it("缺少 workspaces 的残缺备份被拒绝，避免静默清空现有工作区", () => {
    const r = parseBackup(JSON.stringify({ app: "with-work", version: 5 }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain("工作区");
  });

  it("workspaces 非数组时同样拒绝", () => {
    const r = parseBackup(JSON.stringify({ app: "with-work", version: 5, workspaces: "坏数据" }));
    expect(r.ok).toBe(false);
  });

  it("工作区含非法条目时拒绝整份备份，重复 ID 会自动去重", () => {
    const invalid = parseBackup(
      JSON.stringify({ ...BASE_BACKUP, version: 5, workspaces: [{ id: "w1" }, null] }),
    );
    expect(invalid.ok).toBe(false);
    if (!invalid.ok) expect(invalid.error).toContain("工作区第 2 项");

    const duplicate = parseBackup(
      JSON.stringify({
        ...BASE_BACKUP,
        version: 5,
        workspaces: [
          { id: "same", name: "一", left: "甲" },
          { id: "same", name: "二", left: "乙" },
        ],
      }),
    );
    expect(duplicate.ok).toBe(true);
    if (duplicate.ok) {
      expect(new Set(duplicate.data.workspaces.map((workspace) => workspace.id)).size).toBe(2);
    }
  });

  it("旧备份缺少 theme 时补为跟随系统，而不是被强制成浅色", () => {
    const r = parseBackup(
      JSON.stringify({ ...BASE_BACKUP, version: 1, workspaces: [], settings: {} }),
    );
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.data.settings.theme).toBe("system");
  });

  it("设置里类型不对的字段在导入时被校验掉", () => {
    const r = parseBackup(
      JSON.stringify({
        ...BASE_BACKUP,
        version: 5,
        workspaces: [],
        settings: { theme: "dark", fontSize: "big", wordWrap: 0 },
      }),
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.data.settings.theme).toBe("dark");
    expect(r.data.settings.fontSize).toBe(14);
    expect(r.data.settings.wordWrap).toBe(true);
  });

  it("version 为非数字时给出「文件损坏」而不是误报版本不支持", () => {
    const r = parseBackup(JSON.stringify({ ...BASE_BACKUP, version: "3", workspaces: [] }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain("损坏");
  });

  it("集合中包含非法条目时拒绝整个备份，避免导入后静默丢数据", () => {
    const r = parseBackup(
      JSON.stringify({
        ...BASE_BACKUP,
        version: 5,
        rules: [{ id: "broken" }],
      }),
    );
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain("替换规则");
  });

  it("v1/v2 的 diff 只回填到没有内容的工作区", async () => {
    const d = {
      ...BASE_BACKUP,
      version: 2,
      workspaces: [{ id: "w1", name: "一号", content: "一号自己的内容" }],
      diff: { left: "别的工作区的快照", right: "" },
    };
    const r = parseBackup(JSON.stringify(d));
    expect(r.ok).toBe(true);
    if (!r.ok) return;

    await applyBackup(r.data);

    expect(useWorkspaceStore().workspaces[0].left).toBe("一号自己的内容");
  });

  it("导入旧备份时把只有 content 的工作区迁移到左栏", async () => {
    const d = {
      ...BASE_BACKUP,
      version: 3,
      templates: [],
      textTemplates: [],
      workspaces: [{ id: "w1", name: "旧工作区", content: "旧版单栏内容" }],
    };
    const r = parseBackup(JSON.stringify(d));
    expect(r.ok).toBe(true);
    if (!r.ok) return;

    await applyBackup(r.data);

    const ws = useWorkspaceStore().workspaces[0];
    expect(ws.left).toBe("旧版单栏内容");
    expect(ws.right).toBe("");
  });

  it("导入 v1/v2 备份时用 diff 填补空栏，且不覆盖已迁移的内容", async () => {
    const d = {
      ...BASE_BACKUP,
      version: 2,
      workspaces: [{ id: "w1", name: "旧工作区", content: "单栏内容" }],
      diff: { left: "左栏", right: "右栏" },
    };
    const r = parseBackup(JSON.stringify(d));
    expect(r.ok).toBe(true);
    if (!r.ok) return;

    await applyBackup(r.data);

    const ws = useWorkspaceStore().workspaces[0];
    // 左栏保留迁移出来的单栏内容，右栏此前为空，用 diff 补上
    expect(ws.left).toBe("单栏内容");
    expect(ws.right).toBe("右栏");
  });

  it("导入 v1/v2 备份且工作区没有任何内容时，diff 两栏都回填", async () => {
    const d = {
      ...BASE_BACKUP,
      version: 1,
      workspaces: [{ id: "w1", name: "空工作区" }],
      diff: { left: "左栏", right: "右栏" },
    };
    const r = parseBackup(JSON.stringify(d));
    expect(r.ok).toBe(true);
    if (!r.ok) return;

    await applyBackup(r.data);

    const ws = useWorkspaceStore().workspaces[0];
    expect(ws.left).toBe("左栏");
    expect(ws.right).toBe("右栏");
  });

  it("导入 v3 及更新备份时不把 diff 快照覆盖到恢复出的工作区", async () => {
    const d = {
      ...BASE_BACKUP,
      version: 5,
      templates: [],
      textTemplates: [],
      workspaces: [{ id: "w1", name: "一号", left: "一号自己的内容", right: "右栏" }],
      diff: { left: "另一个工作区的快照", right: "快照右栏" },
    };
    const r = parseBackup(JSON.stringify(d));
    expect(r.ok).toBe(true);
    if (!r.ok) return;

    await applyBackup(r.data);

    const ws = useWorkspaceStore().workspaces[0];
    expect(ws.left).toBe("一号自己的内容");
    expect(ws.right).toBe("右栏");
  });

  it("导入备份递增代次并解除旧的文件绑定", async () => {
    const store = useWorkspaceStore();
    const before = store.replaceGeneration;
    workspaceFileBindings.value = [
      {
        workspaceId: "w1",
        name: "旧文件.txt",
        handle: { name: "旧文件.txt" } as FileSystemFileHandle,
        boundAt: 1,
        side: "left",
      },
    ];
    const r = parseBackup(
      JSON.stringify({
        ...BASE_BACKUP,
        version: 5,
        workspaces: [{ id: "w1", name: "导入", left: "新内容" }],
      }),
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;

    await applyBackup(r.data);

    expect(store.replaceGeneration).toBe(before + 1);
    expect(workspaceFileBindings.value).toEqual([]);
  });
});

describe("workspaceExportText", () => {
  it("单栏时导出左栏内容", () => {
    const ws = { id: "w1", name: "工作区", left: "只有左栏" };
    expect(workspaceExportText(ws)).toBe("只有左栏");
  });

  it("双栏时用分隔线拼接左右内容", () => {
    const ws = { id: "w1", name: "工作区", left: "左", right: "右" };
    expect(workspaceExportText(ws)).toBe("左\n\n===== with-work split =====\n\n右");
  });

  it("只有右栏时导出右栏内容", () => {
    const ws = { id: "w1", name: "工作区", left: "", right: "只有右栏" };
    expect(workspaceExportText(ws)).toBe("只有右栏");
  });
});

describe("规则 / 模板解析", () => {
  it("parseRules 接受规则数组", () => {
    const r = parseRules(
      JSON.stringify([
        { id: "1", name: "n", find: "f", replace: "r", isRegex: false, matchCase: false },
      ]),
    );
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.rules).toHaveLength(1);
  });

  it("parseRules 拒绝非数组", () => {
    expect(parseRules(JSON.stringify({ a: 1 })).ok).toBe(false);
  });

  it("parseRules 拒绝损坏的 JSON", () => {
    expect(parseRules("nope").ok).toBe(false);
  });

  it("parseRules 拒绝字段类型或必要字段不正确的条目", () => {
    expect(parseRules(JSON.stringify([{ id: "r1", find: 1 }])).ok).toBe(false);
    expect(parseRules(JSON.stringify([{ id: "r1", find: "" }])).ok).toBe(false);
  });

  it("parseTemplates 接受排序模板数组", () => {
    const r = parseTemplates(JSON.stringify([{ id: "1", name: "n", items: ["a", "b"] }]));
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.templates).toHaveLength(1);
  });

  it("parseTemplates 拒绝 items 不是字符串数组的模板", () => {
    expect(parseTemplates(JSON.stringify([{ id: "1", name: "n", items: [1] }])).ok).toBe(false);
  });

  it("parseTextTemplates 接受文本模板数组", () => {
    const r = parseTextTemplates(JSON.stringify([{ id: "1", name: "n", text: "内容" }]));
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.templates).toHaveLength(1);
  });

  it("parseTextTemplates 拒绝缺少文本内容的模板", () => {
    expect(parseTextTemplates(JSON.stringify([{ id: "1", name: "n" }])).ok).toBe(false);
  });
});

describe("clearAllStoredData", () => {
  it("连同内置数据标记一起清除，使内置规则与模板可以重新注入", async () => {
    localStorage.setItem(SEEDED_KEY, JSON.stringify(["builtin-rule-angle-bracket"]));
    localStorage.setItem("ww:staging", JSON.stringify({ items: [{ id: "s1", text: "x" }] }));
    useRulesStore().replaceAll([]);
    useTemplatesStore().replaceAll([]);

    await clearAllStoredData();

    expect(localStorage.getItem(SEEDED_KEY)).toBeNull();
    expect(localStorage.getItem("ww:staging")).toBeNull();

    // 清空后重新注入：内置规则与排序模板必须回来
    seedDefaultData();
    expect(useRulesStore().rules.map((r) => r.id)).toContain("builtin-rule-angle-bracket");
    expect(useTemplatesStore().templates.map((t) => t.id)).toContain(
      "builtin-sort-shandong-cities",
    );
  });
});
