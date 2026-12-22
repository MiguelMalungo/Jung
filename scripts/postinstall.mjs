// This project may live inside iCloud Drive. iCloud must not try to sync node_modules:
// it is large, it is rebuilt by "npm install", and a half-synced copy breaks the app.
// On macOS this marks the folder as "do not sync". Everywhere else it does nothing.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const dir = path.resolve(import.meta.dirname, '../node_modules');
if (process.platform === 'darwin' && fs.existsSync(dir)) {
  try {
    execFileSync('xattr', ['-w', 'com.apple.fileprovider.ignore#P', '1', dir]);
  } catch {
    /* not fatal: outside iCloud Drive the mark is not needed */
  }
}
