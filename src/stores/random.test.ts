import { beforeEach, describe, expect, it } from "vitest";
import { resetStores } from "@/test/resetStores";
import { useRandomStore } from "@/stores/random";
import { RANDOM_HISTORY_LIMIT, createDefaultRandomState } from "@/lib/randomState";

beforeEach(() => {
  resetStores();
});

describe("random store", () => {
  it("记录并限制历史，可按工具清空", () => {
    const store = useRandomStore();
    for (let index = 0; index < 60; index++) {
      store.addHistory(index % 2 === 0 ? "wheel" : "pick", `结果 ${index}`);
    }
    expect(store.history).toHaveLength(RANDOM_HISTORY_LIMIT);

    store.clearHistory("wheel");
    expect(store.history.every((entry) => entry.tool === "pick")).toBe(true);
    store.clearHistory();
    expect(store.history).toEqual([]);
  });

  it("修改选项时清理失效的已抽项，并支持快照恢复", () => {
    const store = useRandomStore();
    store.setWheelOptions(["甲", "乙"]);
    store.wheelRemovePicked = true;
    store.markWheelPicked("甲");
    store.setWheelOptions(["乙"]);
    expect(store.wheelPicked).toEqual([]);

    store.markWheelPicked("乙");
    const snapshot = store.snapshot();
    store.replaceAll({ ...createDefaultRandomState(), wheelOptions: [] });
    expect(store.wheelOptions).toEqual([]);
    expect(store.wheelPicked).toEqual([]);

    store.replaceAll(snapshot);
    expect(store.wheelOptions).toEqual(["乙"]);
    expect(store.wheelPicked).toEqual(["乙"]);
  });
});
