import { beforeEach, describe, expect, it, vi } from "vitest";

const clearState = vi.hoisted(() => vi.fn(async () => true));

vi.mock("@/lib/persistenceDb", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/persistenceDb")>();
  return { ...actual, clearPersistedValues: clearState };
});

import { clearAllStoredData } from "@/lib/backup";
import { persistenceState, resetPersistenceForTests } from "./persist";

describe("清空所有数据失败处理", () => {
  beforeEach(() => {
    localStorage.clear();
    clearState.mockReset();
    clearState.mockResolvedValue(true);
    resetPersistenceForTests();
  });

  it("IndexedDB 清理失败时返回 false 并保留 localStorage 镜像", async () => {
    localStorage.setItem("ww:workspaces", JSON.stringify({ workspaces: [], activeId: null }));
    localStorage.setItem("ww:persist-meta", JSON.stringify({ "ww:workspaces": 1 }));
    clearState.mockResolvedValueOnce(false);

    const cleared = await clearAllStoredData();

    expect(cleared).toBe(false);
    expect(localStorage.getItem("ww:workspaces")).not.toBeNull();
    expect(localStorage.getItem("ww:persist-meta")).not.toBeNull();
    expect(persistenceState.status).toBe("saved");
  });
});
