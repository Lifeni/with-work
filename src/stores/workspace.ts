import { ref } from "vue";
import { defineStore } from "pinia";
import type { Workspace } from "@/types";

const WORKSPACE_ID_BYTES = 6;
const WORKSPACE_ID_HEX_LENGTH = WORKSPACE_ID_BYTES * 2;
const WORKSPACE_ID_MODULO = 1n << BigInt(WORKSPACE_ID_HEX_LENGTH * 4);

function randomHex(): string {
  const bytes = new Uint8Array(WORKSPACE_ID_BYTES);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function nextId(existing: readonly Workspace[]): string {
  let candidate = randomHex();
  for (;;) {
    if (!existing.some((workspace) => workspace.id === candidate)) return candidate;
    candidate = ((BigInt(`0x${candidate}`) + 1n) % WORKSPACE_ID_MODULO)
      .toString(16)
      .padStart(WORKSPACE_ID_HEX_LENGTH, "0");
  }
}

export const useWorkspaceStore = defineStore("workspace", () => {
  const workspaces = ref<Workspace[]>([]);
  const activeId = ref<string | null>(null);
  /** 整体替换（备份导入）代次；编辑器据此销毁旧文档与撤销历史 */
  const replaceGeneration = ref(0);

  function nextDefaultName(): string {
    const used = new Set(workspaces.value.map((workspace) => workspace.name));
    const preferred = workspaces.value.length + 1;
    if (!used.has(`工作区 ${preferred}`)) return `工作区 ${preferred}`;
    for (let index = 1; index < preferred; index++) {
      if (!used.has(`工作区 ${index}`)) return `工作区 ${index}`;
    }
    let index = preferred + 1;
    while (used.has(`工作区 ${index}`)) index++;
    return `工作区 ${index}`;
  }

  function createWorkspace(name?: string): string {
    const id = nextId(workspaces.value);
    const ws: Workspace = {
      id,
      name: name?.trim() || nextDefaultName(),
      left: "",
      right: "",
    };
    workspaces.value = [...workspaces.value, ws];
    activeId.value = id;
    return id;
  }

  function deleteWorkspace(id: string) {
    const next = workspaces.value.filter((w) => w.id !== id);
    if (activeId.value === id) {
      const idx = workspaces.value.findIndex((w) => w.id === id);
      const after = next[Math.min(idx, next.length - 1)] ?? null;
      activeId.value = after ? after.id : null;
    }
    workspaces.value = next;
  }

  function renameWorkspace(id: string, name: string) {
    workspaces.value = workspaces.value.map((w) =>
      w.id === id ? { ...w, name: name || w.name } : w,
    );
  }

  function setActive(id: string) {
    activeId.value = id;
  }

  function setLeft(id: string, left: string) {
    workspaces.value = workspaces.value.map((w) => (w.id === id ? { ...w, left } : w));
  }

  function setRight(id: string, right: string) {
    workspaces.value = workspaces.value.map((w) => (w.id === id ? { ...w, right } : w));
  }

  function swapSides(id: string) {
    workspaces.value = workspaces.value.map((w) =>
      w.id === id ? { ...w, left: w.right ?? "", right: w.left ?? "" } : w,
    );
  }

  function replaceAll(next: Workspace[]) {
    workspaces.value = next;
    activeId.value = next[0]?.id ?? null;
    replaceGeneration.value++;
  }

  return {
    workspaces,
    activeId,
    replaceGeneration,
    createWorkspace,
    deleteWorkspace,
    renameWorkspace,
    setActive,
    setLeft,
    setRight,
    swapSides,
    replaceAll,
  };
});
