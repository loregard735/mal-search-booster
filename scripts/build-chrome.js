// Builds the Chrome (MV3) extension into chrome-dist/.
// Copies manifest.chrome.json (as manifest.json), src/*.js and _locales/.
// Pass --zip to also create chrome-dist.zip for the Chrome Web Store.

const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'chrome-dist');
const SRC = path.join(ROOT, 'src');
const ZIP = path.join(ROOT, 'chrome-dist.zip');

fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(path.join(DIST, 'src'), { recursive: true });

fs.copyFileSync(path.join(ROOT, 'manifest.chrome.json'), path.join(DIST, 'manifest.json'));
for (const file of fs.readdirSync(SRC)) {
  if (file.endsWith('.js')) fs.copyFileSync(path.join(SRC, file), path.join(DIST, 'src', file));
}
fs.cpSync(path.join(ROOT, '_locales'), path.join(DIST, '_locales'), { recursive: true });
console.log('Chrome extension built at', DIST);

if (process.argv.includes('--zip')) {
  fs.rmSync(ZIP, { force: true });
  try {
    if (process.platform === 'win32') {
      execFileSync('powershell', [
        '-NoProfile', '-Command',
        `Compress-Archive -Path '${DIST}\\*' -DestinationPath '${ZIP}' -Force`,
      ], { stdio: 'inherit' });
    } else {
      execFileSync('zip', ['-r', ZIP, '.'], { cwd: DIST, stdio: 'inherit' });
    }
    console.log('Zip created at', ZIP);
  } catch (error) {
    console.error('Could not create zip:', error.message);
    process.exitCode = 1;
  }
}
