// Imported first by main.ts so `.env` is in process.env before any module reads configuration.
import { loadDotEnv } from './env';

loadDotEnv();
