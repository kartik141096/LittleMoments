import type { UploadInstruction } from '@little-moments/shared';

/** Default PUT implementation using expo-file-system's native upload task (reports progress). */
export async function putFile(
  localUri: string,
  instruction: UploadInstruction,
  opts: { mimeType: string; onProgress: (fraction: number) => void; signal: AbortSignal },
): Promise<void> {
  const { File, UploadType } = await import('expo-file-system');
  const file = new File(localUri);
  const headers: Record<string, string> = { 'Content-Type': opts.mimeType, ...instruction.headers };
  const result = await file.upload(instruction.url, {
    httpMethod: instruction.method,
    uploadType: UploadType.BINARY_CONTENT,
    headers,
    mimeType: opts.mimeType,
    sessionType: 'foreground',
    signal: opts.signal,
    onProgress: ({ bytesSent, totalBytes }) => {
      if (totalBytes > 0) opts.onProgress(bytesSent / totalBytes);
    },
  });
  if (result.status < 200 || result.status >= 300) {
    throw new Error(`Storage responded with ${result.status}`);
  }
}
