<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from "vue";
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Braces,
  Highlight,
  LetterCase,
  Replace,
  Settings,
} from "@vicons/tabler";
import { NSelect, type SelectNodeProps } from "naive-ui";
import Button from "@/components/ui/button.vue";
import Input from "@/components/ui/input.vue";
import RulesDialog from "@/components/shared/RulesDialog.vue";
import Toggle from "@/components/ui/toggle.vue";
import { setRuleApplyListener } from "@/lib/editorBridge";
import { applyReplacementsResult, computeReplacement } from "@/lib/replace";
import { useDebounce } from "@/hooks/useDebounce";
import { useMobileLayout } from "@/hooks/useMobileLayout";
import type {
  EditorDecoration,
  EditorDecorationsCollection,
  EditorDisposable,
  EditorInstance,
  EditorMatch,
  EditorRange,
} from "@/lib/editor/types";
import { useRulesStore } from "@/stores/rules";
import { useSettingsStore } from "@/stores/settings";
import { useToastStore } from "@/stores/toast";
import type { ReplaceRule } from "@/types";

interface MatchInfo {
  line: number;
  col: number;
  range: EditorRange;
  text: string;
  groups: string[];
}

interface Props {
  focusedEditor: EditorInstance | null;
}

const props = defineProps<Props>();
const editor = computed(() => props.focusedEditor);
const find = ref("");
const replace = ref("");
const isRegex = ref(false);
const matchCase = ref(false);
const highlightAll = ref(true);
const matches = ref<MatchInfo[]>([]);
const matchesTruncated = ref(false);
const current = ref(0);
const findError = ref<string | null>(null);
const rulesOpen = ref(false);
const ruleDraft = ref<{
  find: string;
  replace: string;
  isRegex: boolean;
  matchCase: boolean;
} | null>(null);
const findInputRef = ref<InstanceType<typeof Input> | null>(null);
const decorationsRef = ref<EditorDecorationsCollection | null>(null);
const currentRef = ref(0);
const rulesStore = useRulesStore();
const settingsStore = useSettingsStore();
const toast = useToastStore().push;
const isMobile = useMobileLayout();

const ruleSelectOptions = computed(() =>
  rulesStore.rules.map((rule) => ({ label: rule.name, value: rule.id })),
);
const RULE_SELECT_MENU_PROPS = {
  class: "ww-select-menu",
  id: "ww-replace-rule-options",
  role: "listbox",
  "aria-label": "替换规则",
};
const RULE_SELECT_INPUT_PROPS = {
  role: "combobox" as const,
  "aria-label": "替换规则",
  "aria-autocomplete": "list" as const,
  "aria-haspopup": "listbox" as const,
  "aria-controls": "ww-replace-rule-options",
};
const ruleSelectOpen = ref(false);
const ruleSelect = ref<string | null>(null);
const ruleSelectInputProps = computed(() => ({
  ...RULE_SELECT_INPUT_PROPS,
  "aria-expanded": ruleSelectOpen.value,
}));
const ruleNodeProps: SelectNodeProps = (option) => ({
  role: "option",
  "aria-selected":
    String((option as { value?: string | number }).value ?? "") === String(ruleSelect.value ?? "")
      ? "true"
      : "false",
});

function editorToolbarVisible(id: string) {
  return !settingsStore.hiddenEditorToolbarItems.includes(id);
}

const documentVersion = ref(0);
let contentSub: EditorDisposable | null = null;
let documentChangeSub: EditorDisposable | null = null;

function attachContentSub(ed: EditorInstance) {
  contentSub?.dispose();
  contentSub = null;
  const document = ed.getDocument();
  if (!document) return;
  contentSub = document.onDidChangeContent(() => {
    documentVersion.value++;
  });
}

function subscribeFocusedDocument(ed: EditorInstance | null) {
  contentSub?.dispose();
  contentSub = null;
  documentChangeSub?.dispose();
  documentChangeSub = null;
  decorationsRef.value?.clear();
  decorationsRef.value = null;
  if (!ed) return;
  attachContentSub(ed);
  documentChangeSub =
    ed.onDidChangeDocument?.(() => {
      attachContentSub(ed);
      decorationsRef.value?.clear();
      decorationsRef.value = null;
      matches.value = [];
      matchesTruncated.value = false;
      current.value = 0;
      documentVersion.value++;
    }) ?? null;
}

watch(() => props.focusedEditor, subscribeFocusedDocument, { immediate: true });
const debouncedFind = useDebounce(find, 200);
watch(current, (v) => {
  currentRef.value = v;
});

function applyDecorations(infos: MatchInfo[], idx: number, highlight: boolean) {
  const ed = editor.value;
  if (!ed) return;
  const coll = decorationsRef.value ?? ed.createDecorationsCollection();
  decorationsRef.value = coll;
  const decs: EditorDecoration[] = [];
  infos.forEach((m, i) => {
    if (!highlight && i !== idx) return;
    decs.push({
      range: m.range,
      options: {
        className: i === idx ? "ww-find-current" : "ww-find-match",
        stickiness: 1,
      },
    });
  });
  coll.set(decs);
}

watch(
  [debouncedFind, isRegex, matchCase, highlightAll, () => props.focusedEditor, documentVersion],
  () => {
    const ed = editor.value;
    const document = ed?.getDocument();
    if (!ed || !document || !debouncedFind.value) {
      decorationsRef.value?.clear();
      decorationsRef.value = null;
      matches.value = [];
      matchesTruncated.value = false;
      current.value = 0;
      findError.value = null;
      return;
    }
    if (isRegex.value) {
      try {
        new RegExp(debouncedFind.value, matchCase.value ? "" : "i");
      } catch {
        decorationsRef.value?.clear();
        decorationsRef.value = null;
        findError.value = "正则表达式无效";
        matches.value = [];
        matchesTruncated.value = false;
        current.value = 0;
        return;
      }
    }
    let ms: EditorMatch[];
    try {
      ms = document.findMatches(
        debouncedFind.value,
        true,
        isRegex.value,
        matchCase.value,
        null,
        true,
        10001,
      );
    } catch {
      findError.value = "正则表达式无效";
      matches.value = [];
      matchesTruncated.value = false;
      current.value = 0;
      return;
    }
    findError.value = null;
    matchesTruncated.value = ms.length > 10000;
    const visibleMatches = matchesTruncated.value ? ms.slice(0, 10000) : ms;
    const infos: MatchInfo[] = visibleMatches.map((m) => ({
      line: m.range.startLineNumber,
      col: m.range.startColumn,
      range: m.range,
      text: m.matches?.[0] ?? "",
      groups: m.matches?.slice(1) ?? [],
    }));
    matches.value = infos;
    const idx = Math.min(currentRef.value, Math.max(infos.length - 1, 0));
    current.value = idx;
    applyDecorations(infos, idx, highlightAll.value);
  },
);

function navigate(idx: number) {
  if (idx < 0 || idx >= matches.value.length || !editor.value) return;
  current.value = idx;
  currentRef.value = idx;
  applyDecorations(matches.value, idx, highlightAll.value);
  editor.value.revealRangeInCenter(matches.value[idx].range);
  editor.value.setPosition({ lineNumber: matches.value[idx].line, column: matches.value[idx].col });
  editor.value.focus();
}

function replaceOne() {
  const ed = editor.value;
  if (!ed) return;
  const m = matches.value[currentRef.value];
  if (!m) {
    toast("没有匹配项可替换");
    return;
  }
  ed.executeEdits("ww-replace", [
    { range: m.range, text: computeReplacement(replace.value, isRegex.value, m.text, m.groups) },
  ]);
  ed.focus();
}

function replaceAll() {
  const ed = editor.value;
  if (!ed) return;
  const document = ed.getDocument();
  if (!document || !debouncedFind.value) {
    toast("没有匹配项可替换");
    return;
  }
  // 编辑器内部按 LF 归一化搜索；全量替换使用同一份文本，写入时再由文档还原原换行符。
  const source = document.getValue().replace(/\r\n?/g, "\n");
  const result = applyReplacementsResult(
    source,
    debouncedFind.value,
    replace.value,
    isRegex.value,
    matchCase.value,
  );
  if (!result.ok) {
    toast(result.error);
    return;
  }
  if (result.text === source) {
    toast("没有匹配项可替换");
    return;
  }
  ed.executeEdits("ww-replace-all", [{ range: document.getFullRange(), text: result.text }]);
  ed.focus();
  toast(matchesTruncated.value ? "已替换全部匹配项" : `已替换 ${matches.value.length} 处`);
}

function applyRule(rule: ReplaceRule) {
  find.value = rule.find;
  replace.value = rule.replace;
  isRegex.value = rule.isRegex;
  matchCase.value = rule.matchCase;
  toast(`已应用规则：${rule.name}`);
}

function selectRule(value: string | number | null) {
  if (value == null) return;
  const rule = rulesStore.rules.find((candidate) => candidate.id === String(value));
  if (rule) applyRule(rule);
  ruleSelect.value = null;
}

const ruleListener = (rule: ReplaceRule) => applyRule(rule);

onMounted(() => setRuleApplyListener(ruleListener));
onUnmounted(() => {
  contentSub?.dispose();
  contentSub = null;
  documentChangeSub?.dispose();
  documentChangeSub = null;
  decorationsRef.value?.clear();
  decorationsRef.value = null;
  setRuleApplyListener(null);
});

function open() {
  void nextTick(() => setTimeout(() => findInputRef.value?.focus(), 60));
}
defineExpose({ open });
</script>

<template>
  <div
    data-ww-group="find"
    :class="
      isMobile
        ? 'grid w-full min-w-0 grid-cols-[1fr_auto] items-center gap-2'
        : 'flex min-w-min flex-[1_1_15rem] flex-nowrap items-center gap-1.5'
    "
  >
    <h3 v-if="isMobile" class="col-start-1 row-start-1 m-0 text-xs font-semibold text-foreground">
      查找
    </h3>
    <div
      data-ww-input-box
      :class="
        isMobile
          ? 'relative col-span-2 row-start-2 min-w-0'
          : 'relative min-w-[6rem] flex-1 basis-0'
      "
    >
      <Input
        ref="findInputRef"
        v-model="find"
        aria-label="查找文本"
        placeholder="查找"
        data-ww-input="find"
        class="w-full min-w-0"
        :style="{ '--n-padding-right': '48px' }"
      />
      <span
        v-if="find.trim()"
        title="匹配数（当前 / 总数）"
        role="status"
        aria-live="polite"
        aria-atomic="true"
        :aria-label="
          findError
            ? '正则表达式无效'
            : matchesTruncated
              ? `前 10000 项中当前第 ${current + 1} 项，仍有更多匹配`
              : matches.length > 0
                ? `第 ${current + 1} 项，共 ${matches.length} 项匹配`
                : '没有匹配项'
        "
        :class="[
          'pointer-events-none absolute inset-y-0 right-2.5 flex items-center font-mono text-[10px]',
          findError ? 'text-destructive' : 'text-muted-foreground',
        ]"
      >
        {{
          findError
            ? "无效"
            : matchesTruncated
              ? "10000+"
              : matches.length > 0
                ? `${current + 1}/${matches.length}`
                : "0"
        }}
      </span>
    </div>
    <div
      v-if="editorToolbarVisible('find-options')"
      data-ww-item="find-options"
      :class="
        isMobile
          ? 'relative z-10 col-span-2 row-start-3 flex items-center gap-1.5'
          : 'relative z-10 flex shrink-0 items-center gap-1.5'
      "
    >
      <Toggle
        :active="isRegex"
        :icon-only="!isMobile"
        title="正则表达式"
        @click="isRegex = !isRegex"
        class="shrink-0"
      >
        <Braces />
        <span v-if="isMobile">正则</span>
      </Toggle>
      <Toggle
        :active="matchCase"
        :icon-only="!isMobile"
        title="区分大小写"
        @click="matchCase = !matchCase"
        class="shrink-0"
      >
        <LetterCase />
        <span v-if="isMobile">大小写</span>
      </Toggle>
      <Toggle
        :active="highlightAll"
        :icon-only="!isMobile"
        title="全部高亮"
        @click="highlightAll = !highlightAll"
        class="shrink-0"
      >
        <Highlight />
        <span v-if="isMobile">高亮</span>
      </Toggle>
    </div>
    <div
      v-if="editorToolbarVisible('find-navigation')"
      data-ww-item="find-navigation"
      :class="
        isMobile
          ? 'relative z-10 col-start-2 row-start-1 flex shrink-0 items-center justify-self-end gap-1.5'
          : 'relative z-10 flex shrink-0 items-center gap-1.5'
      "
    >
      <Button
        variant="outline"
        size="icon-sm"
        class="shrink-0"
        title="上一个"
        :disabled="matches.length === 0"
        @click="navigate(current - 1)"
      >
        <ArrowUp />
      </Button>
      <Button
        variant="outline"
        size="icon-sm"
        class="shrink-0"
        title="下一个"
        :disabled="matches.length === 0"
        @click="navigate(current + 1)"
      >
        <ArrowDown />
      </Button>
    </div>
  </div>

  <div
    data-ww-group="replace"
    :class="
      isMobile
        ? 'flex w-full min-w-0 flex-wrap items-center gap-2'
        : 'flex min-w-min flex-[1_1_14rem] items-center gap-1.5'
    "
  >
    <h3 v-if="isMobile" class="m-0 w-full text-xs font-semibold text-foreground">替换</h3>
    <div data-ww-input-box class="relative min-w-[6rem] flex-1 basis-0">
      <Input
        v-model="replace"
        aria-label="替换为"
        placeholder="替换为"
        data-ww-input="replace"
        class="w-full min-w-0"
      />
    </div>
    <NSelect
      v-if="editorToolbarVisible('replace-rules')"
      data-ww-item="replace-rules"
      size="small"
      menu-size="small"
      bordered
      clearable
      filterable
      placeholder="替换规则"
      :value="ruleSelect"
      :options="ruleSelectOptions"
      :consistent-menu-width="false"
      :menu-props="RULE_SELECT_MENU_PROPS"
      :node-props="ruleNodeProps"
      :input-props="ruleSelectInputProps"
      class="ww-control-text shrink-0"
      :style="{ width: '7rem' }"
      @update:value="selectRule"
      @update:show="(show: boolean) => (ruleSelectOpen = show)"
    />
  </div>

  <div
    v-if="editorToolbarVisible('replace-actions') || editorToolbarVisible('replace-manage')"
    data-ww-group="replace-actions"
    :data-ww-item="editorToolbarVisible('replace-actions') ? 'replace-actions' : undefined"
    :class="isMobile ? 'flex w-full items-center gap-2' : 'flex shrink-0 items-center gap-1.5'"
  >
    <template v-if="editorToolbarVisible('replace-actions')">
      <Button
        size="sm"
        variant="secondary"
        :class="isMobile ? '!h-9 flex-1 px-3 text-xs' : 'h-7 shrink-0 px-2'"
        title="替换当前匹配"
        tooltip
        @click="replaceOne"
      >
        <ArrowRight class="size-3.5" />
        <span :class="isMobile ? '' : 'max-[1700px]:sr-only'">替换</span>
      </Button>
      <Button
        size="sm"
        :class="isMobile ? '!h-9 flex-1 px-3 text-xs' : 'h-7 shrink-0 px-2'"
        title="全部替换"
        tooltip
        @click="replaceAll"
      >
        <Replace class="size-3.5" />
        <span :class="isMobile ? '' : 'max-[1700px]:sr-only'">全部替换</span>
      </Button>
    </template>
    <Button
      v-if="editorToolbarVisible('replace-manage')"
      data-ww-item="replace-manage"
      variant="outline"
      size="icon-sm"
      :class="isMobile ? '!size-9 shrink-0' : 'shrink-0'"
      title="管理替换规则"
      @click="
        () => {
          ruleDraft = find.trim() ? { find, replace, isRegex, matchCase } : null;
          rulesOpen = true;
        }
      "
    >
      <Settings />
    </Button>
  </div>

  <p v-if="findError" role="alert" class="basis-full text-xs text-destructive">
    正则表达式无效，请检查语法
  </p>

  <RulesDialog
    :key="
      rulesOpen
        ? ruleDraft
          ? `${ruleDraft.find}|${ruleDraft.replace}|${ruleDraft.isRegex}|${ruleDraft.matchCase}`
          : 'plain'
        : 'closed'
    "
    :open="rulesOpen"
    :initial-draft="ruleDraft"
    @update:open="(v: boolean) => (rulesOpen = v)"
  />
</template>
