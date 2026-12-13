export const MEDIA_QUEUE = 'media';
export const ACCOUNT_QUEUE = 'account';

export const MediaJobs = {
  PROCESS: 'process',
  CLEANUP: 'cleanup',
} as const;

export const AccountJobs = {
  PURGE: 'purge',
} as const;

export interface MediaProcessJob {
  assetId: string;
}

export interface AccountPurgeJob {
  userId: string;
}
