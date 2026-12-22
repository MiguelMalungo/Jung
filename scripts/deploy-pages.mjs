// Publishes the browser-only build (dist-browser.nosync) as the "gh-pages" branch of this
// repository, which GitHub Pages serves. Run through "npm run deploy:pages", which builds first.
//
// The branch only ever holds one commit: the site as it is now, not its history. Nothing in
// the working folder changes: no branch is switched and the staged files are left alone.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const built = path.join(root, 'dist-browser.nosync');
const branch = process.env.JUNG_PAGES_BRANCH || 'gh-pages';
const remote = process.env.JUNG_PAGES_REMOTE || 'origin';

function stop(message) {
  console.error(`[publicar] ${message}`);
  process.exit(1);
}

function git(args, options = {}) {
  // With its output shown on screen (the push), there is nothing to hand back.
  return (execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'], ...options }) ?? '').trim();
}

if (!fs.existsSync(path.join(built, 'index.html')) || !fs.existsSync(path.join(built, '404.html'))) {
  stop('Falta o site construído. Corre primeiro "npm run build:browser".');
}

let gitDir;
let source;
try {
  gitDir = git(['rev-parse', '--absolute-git-dir']);
  source = git(['rev-parse', '--short', 'HEAD']);
  git(['remote', 'get-url', remote]);
} catch {
  stop(`Esta pasta precisa de ser um repositório git com pelo menos um registo e um remoto chamado "${remote}".`);
}

// The site is written into git through a list of files of its own, kept apart from the
// project's, with the built folder as the place the files are read from.
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'jung-pages-'));
try {
  const site = { cwd: built, env: { ...process.env, GIT_DIR: gitDir, GIT_WORK_TREE: built, GIT_INDEX_FILE: path.join(scratch, 'index') } };
  git(['add', '--all', '--force', '--', '.', ':(exclude,glob)**/.DS_Store'], site);
  const files = git(['ls-files'], site).split('\n').filter(Boolean);
  if (!files.includes('index.html') || !files.includes('.nojekyll')) stop('O site construído está incompleto.');
  const tree = git(['write-tree'], site);
  const message = [`Site publicado a partir de ${source}`, process.env.JUNG_PAGES_TRAILER].filter(Boolean).join('\n\n');
  const commit = git(['commit-tree', tree, '-m', message], site);
  git(['push', '--force', remote, `${commit}:refs/heads/${branch}`], { stdio: 'inherit' });
  console.log(`[publicar] ${files.length} ficheiros publicados em "${branch}" (${commit.slice(0, 7)}), a partir de ${source}.`);
} finally {
  fs.rmSync(scratch, { recursive: true, force: true });
}
