export function buildFinalRenderRuntimePlan(workerCount) {
  const count = Math.max(0, Math.floor(Number(workerCount) || 0));
  return Array.from({ length: count }, (_, workerIndex) => ({
    workerIndex,
    isolatedBrowser: true,
    browserKey: `worker-${workerIndex + 1}`
  }));
}
