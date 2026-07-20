# Assets And Inputs

This project does not include media assets. Put your own files in the ignored local paths below.

## Default inputs

- `assets/audio.wav`: source audio for analysis and rendering.
- `assets/lyrics.lrc`: source LRC copied by `npm run analyze`.
- `public/analysis/features.json`: browser-facing audio features.
- `public/lyrics/lyrics.lrc`: browser-facing lyrics.
- `public/assets/cover.png`: browser-facing cover image.
- `public/assets/background.png`: optional background image.

## Environment overrides

- `VIS_AUDIO_PATH`
- `VIS_LYRICS_PATH`
- `VIS_ANALYSIS_PATH`
- `VIS_PUBLIC_LYRICS_PATH`
- `VIS_COVER_PATH`
- `VIS_BACKGROUND_PATH`
- `VIS_TITLE`
- `VIS_ARTIST`
- `VIS_RELEASE`
- `VIS_VERSION_LABEL`
- `VIS_RENDER_LABEL`
- `VIS_CREDIT`
- `VIS_LYRIC_SOURCE`
