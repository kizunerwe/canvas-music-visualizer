# Canvas Music Visualizer

一个基于 TypeScript、Canvas、Vite、Playwright 和 FFmpeg 的音乐可视化视频模板。

它可以把音频分析数据、封面图、背景图和 LRC 歌词组合成一个可实时预览、可离线渲染的视频画面。

## Features

- Canvas 2D 音乐可视化
- LRC 歌词解析与滚动显示
- 可选逐 token 歌词高亮
- FFmpeg 音频特征分析
- Playwright 截帧渲染
- FFmpeg 合成预览片段和最终视频
- 支持标题、版本、素材路径和渲染范围配置

## Requirements

- Node.js 18+
- FFmpeg
- FFprobe

## Quick Start

```bash
npm ci
npm run dev
```

默认开发服务器会监听本地地址，打开终端输出的 URL 即可预览。

## Assets

项目默认读取这些文件：

| Path | Description |
| --- | --- |
| `assets/audio.wav` | 源音频 |
| `assets/lyrics.lrc` | 源 LRC 歌词 |
| `public/assets/cover.png` | 封面图 |
| `public/assets/background.png` | 背景图，可选 |
| `public/analysis/features.json` | 音频分析结果 |
| `public/lyrics/lyrics.lrc` | 浏览器读取的歌词 |
| `public/lyrics/lyrics.karaoke.json` | 可选逐 token 歌词时间轴 |

生成音频分析数据：

```bash
npm run analyze
```

更多路径和环境变量见 [`docs/ASSETS.md`](docs/ASSETS.md)。

## Rendering

渲染预览片段：

```bash
npm run preview
```

渲染最终视频：

```bash
npm run render:final
```

常用环境变量：

```bash
VIS_TITLE="Demo Song"
VIS_ARTIST="Demo Artist"
VIS_VERSION_LABEL="Original"
VIS_RENDER_SIZE="1080p"
VIS_RENDER_FPS="60"
```

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | 启动本地预览 |
| `npm run analyze` | 分析音频并生成可视化数据 |
| `npm run preview` | 渲染预览片段 |
| `npm run frame` | 截取单帧 |
| `npm run render:final` | 渲染最终视频 |
| `npm test` | 运行测试 |
| `npm run typecheck` | TypeScript 类型检查 |
| `npm run build` | 构建前端页面 |

## Project Structure

```text
src/             visualizer and lyric logic
scripts/         analysis and rendering scripts
assets/          local input assets
public/assets/   browser image assets
public/lyrics/   browser lyric files
public/analysis/ browser audio feature data
docs/            notes and input reference
```

## License

MIT
