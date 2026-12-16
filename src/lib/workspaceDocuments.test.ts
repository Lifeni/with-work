import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanupWorkspaceDocuments,
  findWorkspaceIdByDocument,
  getWorkspaceDocuments,
  resetWorkspaceDocuments,
} from "./workspaceDocuments";
import { useWorkspaceStore } from "@/stores/workspace";

beforeEach(() => {
  resetWorkspaceDocuments();
  localStorage.clear();
  useWorkspaceStore().replaceAll([]);
});

afterEach(() => {
  vi.useRealTimers();
});

describe("getWorkspaceDocuments", () => {
  it("首次访问为工作区创建左右文档（内容来自 store）", () => {
    const id = useWorkspaceStore().createWorkspace();
    useWorkspaceStore().setLeft(id, "左内容");
    useWorkspaceStore().setRight(id, "右内容");

    const pair = getWorkspaceDocuments(id);
    expect(pair).not.toBeNull();
    expect(pair!.left.getValue()).toBe("左内容");
    expect(pair!.right.getValue()).toBe("右内容");
  });

  it("再次访问复用缓存的文档（不重复创建）", () => {
    const id = useWorkspaceStore().createWorkspace();
    const first = getWorkspaceDocuments(id);
    const second = getWorkspaceDocuments(id);

    expect(second).toBe(first);
    expect(second!.left).toBe(first!.left);
    expect(second!.right).toBe(first!.right);
  });

  it("不存在的工作区返回 null", () => {
    expect(getWorkspaceDocuments("不存在的id")).toBeNull();
  });

  it("内容变化后防抖更新语言识别", () => {
    vi.useFakeTimers();
    const id = useWorkspaceStore().createWorkspace();
    const pair = getWorkspaceDocuments(id)!;
    expect(pair.left.getLanguageId()).toBe("plaintext");

    pair.left.setValue('{"ok":true}');
    vi.advanceTimersByTime(350);

    expect(pair.left.getLanguageId()).toBe("json");
  });
});

describe("findWorkspaceIdByDocument", () => {
  it("反查左右文档所属的工作区", () => {
    const id = useWorkspaceStore().createWorkspace();
    const pair = getWorkspaceDocuments(id)!;
    expect(findWorkspaceIdByDocument(pair.left)).toBe(id);
    expect(findWorkspaceIdByDocument(pair.right)).toBe(id);
  });

  it("不属于任何缓存的文档返回 null", () => {
    const pair = getWorkspaceDocuments(useWorkspaceStore().createWorkspace())!;
    const foreign = pair.left;
    cleanupWorkspaceDocuments(new Set());
    expect(findWorkspaceIdByDocument(foreign)).toBeNull();
  });
});

describe("cleanupWorkspaceDocuments", () => {
  it("清理已删除工作区的文档", () => {
    const id = useWorkspaceStore().createWorkspace();
    const pair = getWorkspaceDocuments(id)!;

    cleanupWorkspaceDocuments(new Set());
    expect(pair.left.isDisposed()).toBe(true);
    expect(pair.right.isDisposed()).toBe(true);
  });

  it("保留现存工作区的文档（撤销历史不丢）", () => {
    const id = useWorkspaceStore().createWorkspace();
    const pair = getWorkspaceDocuments(id)!;

    cleanupWorkspaceDocuments(new Set([id]));
    expect(pair.left.isDisposed()).toBe(false);
    expect(pair.right.isDisposed()).toBe(false);
    expect(getWorkspaceDocuments(id)).toBe(pair);
  });

  it("删除工作区后重建会创建全新文档", () => {
    const id = useWorkspaceStore().createWorkspace();
    const first = getWorkspaceDocuments(id)!;
    cleanupWorkspaceDocuments(new Set());
    expect(first.left.isDisposed()).toBe(true);

    const second = getWorkspaceDocuments(id)!;
    expect(second).not.toBe(first);
    expect(second.left.isDisposed()).toBe(false);
  });

  it("resetWorkspaceDocuments 销毁并清空全部缓存", () => {
    const id = useWorkspaceStore().createWorkspace();
    const pair = getWorkspaceDocuments(id)!;
    resetWorkspaceDocuments();
    expect(pair.left.isDisposed()).toBe(true);
    expect(pair.right.isDisposed()).toBe(true);
    expect(getWorkspaceDocuments(id)).not.toBe(pair);
  });
});
