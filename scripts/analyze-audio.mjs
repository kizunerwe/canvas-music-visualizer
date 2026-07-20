import { spawnSync } from "node:child_process";
import { mkdir, copyFile, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { getVisualizerInputs } from "./visualizer-inputs.mjs";

const SAMPLE_RATE = 48_000;
const FPS = 60;
const BAND_COUNT = 48;
const FFT_SIZE = 1024;
const MIN_FREQ = 45;
const MAX_FREQ = 18_000;
const SMOOTH_ALPHA = 0.35;

const scriptDir = dirname(fileURLToPath(import.meta.url));
const visualizerDir = resolve(scriptDir, "..");
const {
  audioPath: inputAudioPath,
  lyricsPath: inputLyricsPath,
  analysisPath: outputAnalysisPath,
  publicLyricsPath: outputLyricsPath
} = getVisualizerInputs(process.env);

const clamp01 = (value) => Math.min(1, Math.max(0, value));

const round = (value, digits = 6) => {
  const scale = 10 ** digits;
  return Math.round(value * scale) / scale;
};

const runFfmpeg = (pcmPath) => {
  const result = spawnSync(
    "ffmpeg",
    [
      "-y",
      "-hide_banner",
      "-loglevel",
      "error",
      "-i",
      inputAudioPath,
      "-ac",
      "1",
      "-ar",
      String(SAMPLE_RATE),
      "-f",
      "f32le",
      pcmPath
    ],
    { encoding: "utf8" }
  );

  if (result.status !== 0) {
    throw new Error(
      [
        "FFmpeg failed while converting audio to mono f32le PCM.",
        result.stderr.trim()
      ]
        .filter(Boolean)
        .join("\n")
    );
  }
};

const readPcmSamples = async (pcmPath) => {
  const buffer = await readFile(pcmPath);
  const sampleCount = Math.floor(buffer.byteLength / Float32Array.BYTES_PER_ELEMENT);

  if (buffer.byteOffset % Float32Array.BYTES_PER_ELEMENT === 0) {
    return new Float32Array(buffer.buffer, buffer.byteOffset, sampleCount);
  }

  const samples = new Float32Array(sampleCount);
  for (let index = 0; index < sampleCount; index += 1) {
    samples[index] = buffer.readFloatLE(index * Float32Array.BYTES_PER_ELEMENT);
  }
  return samples;
};

const createHannWindow = (size) => {
  const window = new Float64Array(size);
  for (let index = 0; index < size; index += 1) {
    window[index] = 0.5 * (1 - Math.cos((2 * Math.PI * index) / (size - 1)));
  }
  return window;
};

const createBitReverseTable = (size) => {
  const table = new Uint32Array(size);
  const bits = Math.log2(size);

  for (let index = 0; index < size; index += 1) {
    let reversed = 0;
    for (let bit = 0; bit < bits; bit += 1) {
      reversed = (reversed << 1) | ((index >> bit) & 1);
    }
    table[index] = reversed;
  }

  return table;
};

const createTrigTables = (size) => {
  const cos = new Float64Array(size / 2);
  const sin = new Float64Array(size / 2);

  for (let index = 0; index < size / 2; index += 1) {
    const angle = (2 * Math.PI * index) / size;
    cos[index] = Math.cos(angle);
    sin[index] = Math.sin(angle);
  }

  return { cos, sin };
};

const fft = (real, imaginary, bitReverse, cos, sin) => {
  const size = real.length;

  for (let index = 0; index < size; index += 1) {
    const reversed = bitReverse[index];
    if (reversed > index) {
      [real[index], real[reversed]] = [real[reversed], real[index]];
      [imaginary[index], imaginary[reversed]] = [
        imaginary[reversed],
        imaginary[index]
      ];
    }
  }

  for (let width = 2; width <= size; width *= 2) {
    const halfWidth = width / 2;
    const tableStep = size / width;

    for (let offset = 0; offset < size; offset += width) {
      let tableIndex = 0;

      for (let index = offset; index < offset + halfWidth; index += 1) {
        const pairedIndex = index + halfWidth;
        const twiddleReal = cos[tableIndex];
        const twiddleImaginary = sin[tableIndex];
        const pairedReal = real[pairedIndex];
        const pairedImaginary = imaginary[pairedIndex];
        const tempReal = pairedReal * twiddleReal + pairedImaginary * twiddleImaginary;
        const tempImaginary =
          pairedImaginary * twiddleReal - pairedReal * twiddleImaginary;

        real[pairedIndex] = real[index] - tempReal;
        imaginary[pairedIndex] = imaginary[index] - tempImaginary;
        real[index] += tempReal;
        imaginary[index] += tempImaginary;
        tableIndex += tableStep;
      }
    }
  }
};

const createBandRanges = () => {
  const binHz = SAMPLE_RATE / FFT_SIZE;
  const maxUsableFreq = Math.min(MAX_FREQ, SAMPLE_RATE / 2);
  const ranges = [];

  for (let band = 0; band < BAND_COUNT; band += 1) {
    const lowRatio = band / BAND_COUNT;
    const highRatio = (band + 1) / BAND_COUNT;
    const lowFreq = MIN_FREQ * (maxUsableFreq / MIN_FREQ) ** lowRatio;
    const highFreq = MIN_FREQ * (maxUsableFreq / MIN_FREQ) ** highRatio;
    const startBin = Math.max(1, Math.floor(lowFreq / binHz));
    const endBin = Math.max(startBin, Math.ceil(highFreq / binHz));
    ranges.push({
      startBin,
      endBin: Math.min(FFT_SIZE / 2, endBin)
    });
  }

  return ranges;
};

const createRange = (lowFreq, highFreq) => {
  const binHz = SAMPLE_RATE / FFT_SIZE;
  const startBin = Math.max(1, Math.floor(lowFreq / binHz));
  const endBin = Math.max(startBin, Math.ceil(highFreq / binHz));
  return { startBin, endBin: Math.min(FFT_SIZE / 2, endBin) };
};

const averageMagnitude = (magnitudes, range) => {
  let total = 0;
  let count = 0;

  for (let index = range.startBin; index <= range.endBin; index += 1) {
    total += magnitudes[index] ?? 0;
    count += 1;
  }

  return count === 0 ? 0 : total / count;
};

const percentile = (values, ratio) => {
  const finiteValues = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (finiteValues.length === 0) {
    return 1;
  }

  const index = Math.min(
    finiteValues.length - 1,
    Math.max(0, Math.floor((finiteValues.length - 1) * ratio))
  );
  return finiteValues[index] || finiteValues[finiteValues.length - 1] || 1;
};

const normalizeChannel = (values) => {
  const scale = Math.max(percentile(values, 0.96), 1e-9);
  return values.map((value) => clamp01(Math.sqrt(value / scale)));
};

const smoothFrames = (frames) => {
  if (frames.length === 0) {
    return [];
  }

  const smoothed = [
    {
      ...frames[0],
      bands: [...frames[0].bands]
    }
  ];

  for (let index = 1; index < frames.length; index += 1) {
    const previous = smoothed[index - 1];
    const current = frames[index];

    smoothed.push({
      time: current.time,
      low: previous.low + (current.low - previous.low) * SMOOTH_ALPHA,
      mid: previous.mid + (current.mid - previous.mid) * SMOOTH_ALPHA,
      high: previous.high + (current.high - previous.high) * SMOOTH_ALPHA,
      rms: previous.rms + (current.rms - previous.rms) * SMOOTH_ALPHA,
      bands: current.bands.map(
        (bandValue, bandIndex) =>
          (previous.bands[bandIndex] ?? 0) +
          (bandValue - (previous.bands[bandIndex] ?? 0)) * SMOOTH_ALPHA
      )
    });
  }

  return smoothed;
};

const analyzeSamples = (samples) => {
  const duration = samples.length / SAMPLE_RATE;
  const frameCount = Math.ceil(duration * FPS);
  const hann = createHannWindow(FFT_SIZE);
  const bitReverse = createBitReverseTable(FFT_SIZE);
  const { cos, sin } = createTrigTables(FFT_SIZE);
  const bandRanges = createBandRanges();
  const lowRange = createRange(45, 250);
  const midRange = createRange(250, 4_000);
  const highRange = createRange(4_000, 18_000);
  const real = new Float64Array(FFT_SIZE);
  const imaginary = new Float64Array(FFT_SIZE);
  const magnitudes = new Float64Array(FFT_SIZE / 2 + 1);
  const halfWindow = Math.floor(FFT_SIZE / 2);
  const rawFrames = [];

  for (let frameIndex = 0; frameIndex < frameCount; frameIndex += 1) {
    const time = frameIndex / FPS;
    const centerSample = Math.round(time * SAMPLE_RATE);
    let sumSquares = 0;
    let validSamples = 0;

    imaginary.fill(0);

    for (let index = 0; index < FFT_SIZE; index += 1) {
      const sampleIndex = centerSample - halfWindow + index;
      const sample =
        sampleIndex >= 0 && sampleIndex < samples.length ? samples[sampleIndex] : 0;
      real[index] = sample * hann[index];

      if (sampleIndex >= 0 && sampleIndex < samples.length) {
        sumSquares += sample * sample;
        validSamples += 1;
      }
    }

    fft(real, imaginary, bitReverse, cos, sin);

    for (let bin = 0; bin <= FFT_SIZE / 2; bin += 1) {
      magnitudes[bin] = Math.hypot(real[bin], imaginary[bin]) / FFT_SIZE;
    }

    rawFrames.push({
      time: round(time),
      low: averageMagnitude(magnitudes, lowRange),
      mid: averageMagnitude(magnitudes, midRange),
      high: averageMagnitude(magnitudes, highRange),
      rms: validSamples === 0 ? 0 : Math.sqrt(sumSquares / validSamples),
      bands: bandRanges.map((range) => averageMagnitude(magnitudes, range))
    });
  }

  const normalizedLow = normalizeChannel(rawFrames.map((frame) => frame.low));
  const normalizedMid = normalizeChannel(rawFrames.map((frame) => frame.mid));
  const normalizedHigh = normalizeChannel(rawFrames.map((frame) => frame.high));
  const normalizedRms = normalizeChannel(rawFrames.map((frame) => frame.rms));
  const normalizedBandsByIndex = Array.from({ length: BAND_COUNT }, (_, bandIndex) =>
    normalizeChannel(rawFrames.map((frame) => frame.bands[bandIndex] ?? 0))
  );

  const normalizedFrames = rawFrames.map((frame, frameIndex) => ({
    time: frame.time,
    low: normalizedLow[frameIndex],
    mid: normalizedMid[frameIndex],
    high: normalizedHigh[frameIndex],
    rms: normalizedRms[frameIndex],
    bands: normalizedBandsByIndex.map((bandValues) => bandValues[frameIndex])
  }));

  return {
    duration: round(duration),
    fps: FPS,
    bandCount: BAND_COUNT,
    frames: smoothFrames(normalizedFrames).map((frame) => ({
      time: frame.time,
      low: round(frame.low),
      mid: round(frame.mid),
      high: round(frame.high),
      rms: round(frame.rms),
      bands: frame.bands.map((value) => round(value))
    }))
  };
};

const main = async () => {
  await mkdir(dirname(outputAnalysisPath), { recursive: true });
  await mkdir(dirname(outputLyricsPath), { recursive: true });

  const pcmPath = join(
    tmpdir(),
    `demo-song-${process.pid}-${Date.now()}-${Math.random()
      .toString(16)
      .slice(2)}.f32le`
  );

  try {
    console.log("Converting audio with FFmpeg...");
    runFfmpeg(pcmPath);

    console.log("Reading PCM and calculating 60fps features...");
    const samples = await readPcmSamples(pcmPath);
    const featureData = analyzeSamples(samples);

    await writeFile(outputAnalysisPath, `${JSON.stringify(featureData)}\n`, "utf8");
    await copyFile(inputLyricsPath, outputLyricsPath);
    await syncOptionalKaraokeSidecar(inputLyricsPath, outputLyricsPath);

    console.log(`duration: ${featureData.duration}s`);
    console.log(`frame count: ${featureData.frames.length}`);
    console.log(`analysis output: ${outputAnalysisPath}`);
    console.log(`lyrics output: ${outputLyricsPath}`);
  } finally {
    await rm(pcmPath, { force: true });
  }
};

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

async function syncOptionalKaraokeSidecar(sourceLyricsPath, targetLyricsPath) {
  const sourceKaraokePath = toKaraokeSidecarPath(sourceLyricsPath);
  const targetKaraokePath = toKaraokeSidecarPath(targetLyricsPath);
  if (await fileExists(sourceKaraokePath)) {
    await copyFile(sourceKaraokePath, targetKaraokePath);
    return;
  }

  await rm(targetKaraokePath, { force: true });
}

function toKaraokeSidecarPath(filePath) {
  return /\.lrc$/i.test(filePath) ? filePath.replace(/\.lrc$/i, ".karaoke.json") : `${filePath}.karaoke.json`;
}

async function fileExists(filePath) {
  try {
    await stat(filePath);
    return true;
  } catch {
    return false;
  }
}
