# Pantheon: Reunion — GitHub Pages edition

This folder contains the complete source for the cinematic nine-chapter reader. It is a standalone Vite + React site configured to deploy on GitHub Pages from any repository path.

## Audiobook mode

The **Listen** controls use the revised recorded chapter narration in `public/audio/` by default. The player includes play/pause, chapter navigation, time-based scrubbing, playback speed, automatic chapter advancement, and a saved listening position.

The **Source** menu also keeps **Browser TTS + text sync** as a fallback. It uses the visitor’s installed speech-synthesis voices and retains sentence seeking, sentence highlighting, voice selection, and follow-text mode. Its available voices and sound quality depend on the browser and operating system.

The nine deployable narration files are mono 24 kHz, 96 kbps MP3s totaling about 56.7 MiB. For a future narration revision, replace `public/audio/chapter-00.mp3` through `chapter-08.mp3`, update `audiobookDurations`, and increment `audiobookRevision` in `src/App.tsx`. The lossless WAV files in `narration audio/` are local masters only: Git ignores that folder, Vite does not deploy it, and it should not be uploaded to GitHub.

## Publish on GitHub Pages

1. Create a new empty GitHub repository. A public repository works with GitHub Free.
2. Upload the project files, including the hidden `.github` folder. For a browser upload, leave out `.git`, `node_modules`, `.pnpm-store`, `dist`, and the local `narration audio` WAV-master folder. Alternatively, push with Git; `.gitignore` excludes the generated and local-only folders automatically:

   ```bash
   git init
   git add .
   git commit -m "Publish Pantheon Reunion"
   git branch -M main
   git remote add origin https://github.com/YOUR-NAME/YOUR-REPOSITORY.git
   git push -u origin main
   ```

3. In the repository, open **Settings → Pages**.
4. Under **Build and deployment**, choose **GitHub Actions** as the source.
5. Open the **Actions** tab. The included workflow will install dependencies, build the site, and publish it automatically. When it finishes, the deployment URL appears in the workflow and under Settings → Pages.

Every later push to `main` republishes the site.

## Preview or build locally

Install Node.js 22 or newer, then run:

```bash
npm install
npm run dev
```

For a production build:

```bash
npm run build
npm run preview
```

The generated static site is placed in `dist/`.

## Where to edit things

- `src/story.ts` — the complete sequel text
- `azure-speech-studio-chapters.txt` — paste-ready narration text for all nine chapters
- `scripts/export-azure-chapters.mjs` — regenerates that narration text after story edits
- `src/App.tsx` — layout, chapter data, reader controls, and interactions
- `src/styles.css` — the full visual design
- `src/assets/hero-black-hole.png` — hero artwork
- `public/audio/chapter-00.mp3` through `chapter-08.mp3` — deployable recorded narration
- `public/favicon.svg` — browser icon
- `.github/workflows/deploy-pages.yml` — automatic GitHub Pages deployment

The site stores reading position, narration source, listening position, fallback voice choice, speed, and display preferences only in the visitor’s browser using `localStorage`. It has no server, database, analytics, or external runtime dependency.

## Fan-project note

This is an unofficial, non-commercial fan continuation. Review the rights and fan-content rules that apply to your intended use before publishing or monetizing it.
