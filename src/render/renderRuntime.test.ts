import { describe, expect, it } from "vitest";
import { buildFinalRenderRuntimePlan } from "../../scripts/render-runtime.mjs";

describe("renderRuntime", () => {
  it("isolates each final render worker in its own browser", () => {
    expect(buildFinalRenderRuntimePlan(4)).toEqual([
      { workerIndex: 0, isolatedBrowser: true, browserKey: "worker-1" },
      { workerIndex: 1, isolatedBrowser: true, browserKey: "worker-2" },
      { workerIndex: 2, isolatedBrowser: true, browserKey: "worker-3" },
      { workerIndex: 3, isolatedBrowser: true, browserKey: "worker-4" }
    ]);
  });

  it("returns an empty plan when no workers are requested", () => {
    expect(buildFinalRenderRuntimePlan(0)).toEqual([]);
  });
});
