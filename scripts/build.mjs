import { mkdir, copyFile, cp, rm } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';

const root = resolve('release/koob-html5');
await rm('release', { recursive: true, force: true });
await mkdir(root, { recursive: true });
await copyFile('index.html', resolve(root, 'index.html'));
await cp('src', resolve(root, 'src'), { recursive: true });

await rm('dist', { recursive: true, force: true });
await mkdir('dist', { recursive: true });
await copyFile('index.html', 'dist/index.html');
await cp('src', 'dist/src', { recursive: true });

const zip = spawnSync('zip', ['-qr', '../koob-html5.zip', '.'], { cwd: root, stdio: 'inherit' });
if (zip.status !== 0) {
  console.error('Could not write release/koob-html5.zip');
  process.exit(zip.status || 1);
}
console.log('Built release/koob-html5 and release/koob-html5.zip');
