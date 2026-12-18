import { ref } from "vue";
import { defineStore } from "pinia";
import {
  RANDOM_HISTORY_LIMIT,
  createDefaultRandomState,
  normalizeRandomState,
} from "@/lib/randomState";
import { uid } from "@/lib/utils";
import type {
  RandomGroupMode,
  RandomHistoryEntry,
  RandomNumberSort,
  RandomShuffleMode,
  RandomState,
  RandomToolId,
} from "@/types";

export const useRandomStore = defineStore("random", () => {
  const initial = createDefaultRandomState();
  const wheelOptions = ref([...initial.wheelOptions]);
  const wheelRemovePicked = ref(initial.wheelRemovePicked);
  const wheelPicked = ref<string[]>([]);
  const numberMin = ref(initial.numberMin);
  const numberMax = ref(initial.numberMax);
  const numberCount = ref(initial.numberCount);
  const numberUnique = ref(initial.numberUnique);
  const numberSort = ref<RandomNumberSort>(initial.numberSort);
  const pickNames = ref([...initial.pickNames]);
  const pickCount = ref(initial.pickCount);
  const pickRemovePicked = ref(initial.pickRemovePicked);
  const pickPicked = ref<string[]>([]);
  const shuffleItems = ref([...initial.shuffleItems]);
  const shuffleMode = ref<RandomShuffleMode>(initial.shuffleMode);
  const shuffleGroupMode = ref<RandomGroupMode>(initial.shuffleGroupMode);
  const shuffleGroupValue = ref(initial.shuffleGroupValue);
  const history = ref<RandomHistoryEntry[]>([]);
  const restoreRevision = ref(0);

  function addHistory(tool: RandomToolId, summary: string) {
    const text = summary.trim();
    if (!text) return;
    history.value = [
      { id: uid(), tool, summary: text, createdAt: Date.now() },
      ...history.value,
    ].slice(0, RANDOM_HISTORY_LIMIT);
  }

  function clearHistory(tool?: RandomToolId) {
    history.value = tool ? history.value.filter((entry) => entry.tool !== tool) : [];
  }

  function setWheelOptions(options: string[]) {
    wheelOptions.value = [...options];
    const available = new Set(options);
    wheelPicked.value = wheelPicked.value.filter((item) => available.has(item));
  }

  function markWheelPicked(value: string) {
    if (!wheelRemovePicked.value || !value || wheelPicked.value.includes(value)) return;
    wheelPicked.value = [...wheelPicked.value, value];
  }

  function resetWheelPicked() {
    wheelPicked.value = [];
  }

  function setPickNames(names: string[]) {
    pickNames.value = [...names];
    const available = new Set(names);
    pickPicked.value = pickPicked.value.filter((item) => available.has(item));
  }

  function markPickPicked(values: string[]) {
    if (!pickRemovePicked.value) return;
    const next = new Set(pickPicked.value);
    values.forEach((value) => next.add(value));
    pickPicked.value = [...next];
  }

  function resetPickPicked() {
    pickPicked.value = [];
  }

  function setShuffleItems(items: string[]) {
    shuffleItems.value = [...items];
  }

  function snapshot(): RandomState {
    return normalizeRandomState({
      wheelOptions: wheelOptions.value,
      wheelRemovePicked: wheelRemovePicked.value,
      wheelPicked: wheelPicked.value,
      numberMin: numberMin.value,
      numberMax: numberMax.value,
      numberCount: numberCount.value,
      numberUnique: numberUnique.value,
      numberSort: numberSort.value,
      pickNames: pickNames.value,
      pickCount: pickCount.value,
      pickRemovePicked: pickRemovePicked.value,
      pickPicked: pickPicked.value,
      shuffleItems: shuffleItems.value,
      shuffleMode: shuffleMode.value,
      shuffleGroupMode: shuffleGroupMode.value,
      shuffleGroupValue: shuffleGroupValue.value,
      history: history.value,
    });
  }

  function replaceAll(state: RandomState) {
    const normalized = normalizeRandomState(state);
    wheelOptions.value = [...normalized.wheelOptions];
    wheelRemovePicked.value = normalized.wheelRemovePicked;
    wheelPicked.value = [...normalized.wheelPicked];
    numberMin.value = normalized.numberMin;
    numberMax.value = normalized.numberMax;
    numberCount.value = normalized.numberCount;
    numberUnique.value = normalized.numberUnique;
    numberSort.value = normalized.numberSort;
    pickNames.value = [...normalized.pickNames];
    pickCount.value = normalized.pickCount;
    pickRemovePicked.value = normalized.pickRemovePicked;
    pickPicked.value = [...normalized.pickPicked];
    shuffleItems.value = [...normalized.shuffleItems];
    shuffleMode.value = normalized.shuffleMode;
    shuffleGroupMode.value = normalized.shuffleGroupMode;
    shuffleGroupValue.value = normalized.shuffleGroupValue;
    history.value = normalized.history.map((entry) => ({ ...entry }));
    restoreRevision.value += 1;
  }

  return {
    wheelOptions,
    wheelRemovePicked,
    wheelPicked,
    numberMin,
    numberMax,
    numberCount,
    numberUnique,
    numberSort,
    pickNames,
    pickCount,
    pickRemovePicked,
    pickPicked,
    shuffleItems,
    shuffleMode,
    shuffleGroupMode,
    shuffleGroupValue,
    history,
    restoreRevision,
    addHistory,
    clearHistory,
    setWheelOptions,
    markWheelPicked,
    resetWheelPicked,
    setPickNames,
    markPickPicked,
    resetPickPicked,
    setShuffleItems,
    snapshot,
    replaceAll,
  };
});
