export type ThemeMode = "light" | "dark" | "system";

export interface Workspace {
  id: string;
  name: string;
  /** 双栏编辑器内容（旧数据可能缺失，读取时用 ?? ""） */
  left?: string;
  right?: string;
  /**
   * @deprecated 旧版单栏内容，仅用于兼容历史备份的读写往返，当前版本不再写入。
   * 界面内容一律以 left / right 为准。
   */
  content?: string;
}

export interface StagingItem {
  id: string;
  text: string;
  createdAt: number;
}

export interface ReplaceRule {
  id: string;
  name: string;
  find: string;
  replace: string;
  isRegex: boolean;
  matchCase: boolean;
}

/** 自定义排序模板：用户提供的顺序列表，待排序文本按此顺序排列 */
export interface SortTemplate {
  id: string;
  name: string;
  items: string[];
  /** 分组名（可选，默认未分组） */
  group?: string;
  /** 开头匹配：文本以列表项开头即算匹配（旧数据可能缺失） */
  prefixMatch?: boolean;
}

/** 文本模板：一段可复用的文本，可拖拽/插入到编辑器 */
export interface TextTemplate {
  id: string;
  name: string;
  text: string;
  /** 分组名（可选，默认未分组） */
  group?: string;
}

export interface AppSettings {
  theme: ThemeMode;
  fontSize: number;
  wordWrap: boolean;
  editorFontFamily: string;
  /** 暂存区面板宽度（px），可拖动调节 */
  stagingWidth?: number;
  /** 左编辑器宽度占比（0.25 ~ 0.75），可拖动调节 */
  editorSplit?: number;
  /** 暂存区下方模板区高度（px），可拖动调节 */
  stagingTemplateHeight?: number;
  /** 顶部编辑工具栏中隐藏的功能组 id */
  hiddenEditorToolbarItems?: string[];
  /** 悬浮文字工具栏中隐藏的工具 id */
  hiddenTextToolIds?: string[];
}

export type RandomToolId = "wheel" | "numbers" | "pick" | "shuffle";

export type RandomNumberSort = "none" | "asc" | "desc";

export type RandomShuffleMode = "shuffle" | "groups";

export type RandomGroupMode = "count" | "size";

export interface RandomHistoryEntry {
  id: string;
  tool: RandomToolId;
  summary: string;
  createdAt: number;
}

export interface RandomState {
  wheelOptions: string[];
  wheelRemovePicked: boolean;
  wheelPicked: string[];
  numberMin: number;
  numberMax: number;
  numberCount: number;
  numberUnique: boolean;
  numberSort: RandomNumberSort;
  pickNames: string[];
  pickCount: number;
  pickRemovePicked: boolean;
  pickPicked: string[];
  shuffleItems: string[];
  shuffleMode: RandomShuffleMode;
  shuffleGroupMode: RandomGroupMode;
  shuffleGroupValue: number;
  history: RandomHistoryEntry[];
}

export type SchedulePriority = "high" | "medium" | "low";

/** 日程：日期为本地 YYYY-MM-DD，时间为 HH:mm 或空字符串（全天） */
export interface ScheduleEvent {
  id: string;
  title: string;
  date: string;
  startTime: string;
  endTime: string;
  note: string;
  createdAt: number;
}

export interface ScheduleTask {
  id: string;
  title: string;
  /** 截止日期（YYYY-MM-DD），空字符串表示未设置 */
  dueDate: string;
  priority: SchedulePriority;
  completed: boolean;
  createdAt: number;
}

export interface ScheduleState {
  events: ScheduleEvent[];
  tasks: ScheduleTask[];
}

export interface BackupData {
  app: "with-work";
  /** 备份格式版本：导出时写最新版（7），解析旧文件时保留源版本供迁移判断 */
  version: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  exportedAt: string;
  workspaces: Workspace[];
  staging: StagingItem[];
  rules: ReplaceRule[];
  templates: SortTemplate[];
  textTemplates: TextTemplate[];
  settings: AppSettings;
  random?: RandomState;
  schedule?: ScheduleState;
  diff: { left: string; right: string };
}
