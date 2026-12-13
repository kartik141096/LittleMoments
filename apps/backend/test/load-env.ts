// Runs before each e2e test file: the test environment always wins over anything inherited.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseEnv } from 'node:util';

const parsed = parseEnv(readFileSync(resolve(__dirname, '../.env.test'), 'utf8'));
Object.assign(process.env, parsed);
