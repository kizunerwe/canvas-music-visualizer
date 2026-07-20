import { mkdir } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright";
import { buildRenderAssetOverrides, buildRenderPageUrl, getSongMetaOverridesFromEnv } from "./render-page-url.mjs";
import { previewDir, requireFile, rootDir, startVite } from "./render-utils.mjs";
import { getRenderSize } from "./render-size.mjs";
import { getVisualizerInputs } from "./visualizer-inputs.mjs";

const args = new Map(
  process.argv.slice(2).map((arg, index, all) => {
    if (!arg.startsWith("--")) return [arg, ""];
    return [arg.slice(2), all[index + 1] && !all[index + 1].startsWith("--") ? all[index + 1] : "true"];
  })
);

const time = Number(args.get("time") ?? "30");
const explicitSize = args.get("size");
const renderSize = getRenderSize(explicitSize ? { VIS_PREVIEW_SIZE: explicitSize } : process.env);
const songMeta = getSongMetaOverridesFromEnv(process.env);
const assetOverrides = buildRenderAssetOverrides(getVisualizerInputs(process.env));
const out = path.resolve(rootDir, args.get("out") ?? path.join(previewDir, `frame-${time.toFixed(2)}s.png`));

requireFile(getVisualizerInputs(process.env).analysisPath, "Run `npm run analyze` first.");
requireFile(getVisualizerInputs(process.env).publicLyricsPath, "Run `npm run analyze` first.");

await mkdir(path.dirname(out), { recursive: true });
let server;
let browser;

try {
  server = await startVite();
  browser = await chromium.launch({
    headless: true,
    args: [
      "--enable-gpu",
      "--ignore-gpu-blocklist",
      "--use-angle=d3d11",
      "--enable-features=CanvasOopRasterization"
    ]
  });
  const page = await browser.newPage({
    viewport: { width: renderSize.width, height: renderSize.height },
    deviceScaleFactor: 1
  });
  await page.goto(buildRenderPageUrl(server.url, { time, meta: songMeta, assets: assetOverrides }), {
    waitUntil: "networkidle"
  });
  await page.waitForFunction(() => window.__VISUALIZER_READY__ === true, null, { timeout: 30000 });
  await page.screenshot({ path: out, fullPage: false, animations: "disabled" });
  console.log(`Wrote ${out}`);
} finally {
  await browser?.close();
  server?.stop();
}
