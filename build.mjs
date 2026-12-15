// 빌드 스크립트: src/의 TypeScript를 묶고 manifest와 패널 화면을 복사해서 dist/에 크롬용 확장을 만든다.
import { build } from 'esbuild';
import { copyFile, mkdir, rm } from 'node:fs/promises';

const outdir = 'dist';
await rm(outdir, { recursive: true, force: true });
await mkdir(outdir, { recursive: true });

await build({
  entryPoints: {
    top: 'src/top/index.ts',
    frame: 'src/frame/index.ts',
    background: 'src/background/index.ts',
    panel: 'src/panel/index.ts',
  },
  outdir,
  bundle: true,
  format: 'iife',
  target: 'chrome120',
  sourcemap: 'inline',
  logLevel: 'info',
});

await copyFile('src/manifest.json', `${outdir}/manifest.json`);
await copyFile('src/panel/panel.html', `${outdir}/panel.html`);
console.log(`built → ${outdir}/`);
