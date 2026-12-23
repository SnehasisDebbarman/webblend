import {readdirSync, readFileSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
const directory = new URL('../dist/assets/', import.meta.url);
const files = readdirSync(directory).filter(file => file.endsWith('.js'));
if (!files.length) throw new Error('Expected JavaScript assets in dist.');
const bytes = files.reduce((total,file) => total + gzipSync(readFileSync(new URL(file,directory))).length,0);
const budget = 250 * 1024;
console.log(`All JS chunks (including deferred import/export): ${(bytes/1024).toFixed(1)} KiB gzip / ${budget/1024} KiB budget`);
if (bytes > budget) process.exitCode=1;
