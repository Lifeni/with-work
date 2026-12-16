import * as monaco from "monaco-editor/esm/vs/editor/editor.api";
import { detectLanguage } from "./detect";
import { useWorkspaceStore } from "@/stores/workspace";

/**
 * 工作区 → Monaco Model 缓存。
 * Monaco 的 undo/redo 栈挂在 Model 上：每个工作区持有独立的左右 Model，
 * 切换工作区时换绑 Model 即可保留各自的撤销历史（类似 VS Code 每文件独立撤销）。
 */

interface WorkspaceModels {
  left: monaco.editor.ITextModel;
  right: monaco.editor.ITextModel;
}

const cache = new Map<string, WorkspaceModels>();
const LANGUAGE_DETECT_DEBOUNCE_MS = 350;
const languageTimers = new WeakMap<monaco.editor.ITextModel, ReturnType<typeof setTimeout>>();

function createTrackedModel(text: string) {
  const model = monaco.editor.createModel(text, detectLanguage(text));
  model.onDidChangeContent(() => {
    const existing = languageTimers.get(model);
    if (existing) clearTimeout(existing);
    languageTimers.set(
      model,
      setTimeout(() => {
        languageTimers.delete(model);
        if (model.isDisposed()) return;
        const next = detectLanguage(model.getValue());
        if (model.getLanguageId() !== next) monaco.editor.setModelLanguage(model, next);
      }, LANGUAGE_DETECT_DEBOUNCE_MS),
    );
  });
  return model;
}

/** 获取工作区的模型对；首次访问时创建（内容来自 store），之后复用缓存 */
export function getWorkspaceModels(wsId: string): WorkspaceModels | null {
  const cached = cache.get(wsId);
  if (cached) return cached;
  const ws = useWorkspaceStore().workspaces.find((w) => w.id === wsId);
  if (!ws) return null;
  const left = createTrackedModel(ws.left ?? "");
  const right = createTrackedModel(ws.right ?? "");
  const pair = { left, right };
  cache.set(wsId, pair);
  return pair;
}

/** 清理已不存在工作区的模型（删除工作区时调用，防内存泄漏） */
export function cleanupWorkspaceModels(existingIds: Set<string>) {
  for (const id of [...cache.keys()]) {
    if (!existingIds.has(id)) {
      const pair = cache.get(id);
      pair?.left.dispose();
      pair?.right.dispose();
      cache.delete(id);
    }
  }
}

/**
 * 反查 Model 所属的工作区 id。
 * 切换工作区时编辑器换绑 Model 存在滞后窗口，期间的内容变化事件
 * 用 Model 归属定位真正的工作区，避免写入错误的工作区（内容串台）。
 * 不属于任何缓存（如测试替身）时返回 null，调用方回落当前激活工作区。
 */
export function findWorkspaceIdByModel(model: monaco.editor.ITextModel): string | null {
  for (const [id, pair] of cache) {
    if (pair.left === model || pair.right === model) return id;
  }
  return null;
}

/** 测试辅助：销毁并清空全部缓存 */
export function resetWorkspaceModels() {
  for (const pair of cache.values()) {
    pair.left.dispose();
    pair.right.dispose();
  }
  cache.clear();
}
