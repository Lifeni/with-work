import { createEditorDocument } from "./editor/codemirror";
import type { EditorDocument } from "./editor/types";
import { detectLanguage } from "./detect";
import { useWorkspaceStore } from "@/stores/workspace";

export interface WorkspaceDocuments {
  left: EditorDocument;
  right: EditorDocument;
}

const cache = new Map<string, WorkspaceDocuments>();

/** 获取工作区文档对；首次访问时创建，之后复用 EditorState 与撤销历史 */
export function getWorkspaceDocuments(wsId: string): WorkspaceDocuments | null {
  const cached = cache.get(wsId);
  if (cached) return cached;
  const workspace = useWorkspaceStore().workspaces.find((item) => item.id === wsId);
  if (!workspace) return null;
  const leftText = workspace.left ?? "";
  const rightText = workspace.right ?? "";
  const pair = {
    left: createEditorDocument(leftText, detectLanguage(leftText)),
    right: createEditorDocument(rightText, detectLanguage(rightText)),
  };
  cache.set(wsId, pair);
  return pair;
}

export function cleanupWorkspaceDocuments(existingIds: Set<string>) {
  for (const id of [...cache.keys()]) {
    if (existingIds.has(id)) continue;
    const pair = cache.get(id);
    pair?.left.dispose();
    pair?.right.dispose();
    cache.delete(id);
  }
}

export function findWorkspaceIdByDocument(document: EditorDocument): string | null {
  for (const [id, pair] of cache) {
    if (pair.left === document || pair.right === document) return id;
  }
  return null;
}

export function resetWorkspaceDocuments() {
  for (const pair of cache.values()) {
    pair.left.dispose();
    pair.right.dispose();
  }
  cache.clear();
}
