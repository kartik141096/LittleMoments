import type { UploadInstruction } from '@little-moments/shared';

/**
 * Browser PUT to the pre-signed storage URL with real progress (XMLHttpRequest exposes upload
 * progress; fetch does not). `localUri` is a blob:/data: URI from the file picker or recorder.
 */
export async function putFile(
  localUri: string,
  instruction: UploadInstruction,
  opts: { mimeType: string; onProgress: (fraction: number) => void; signal: AbortSignal },
): Promise<void> {
  const blob = await (await fetch(localUri)).blob();
  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(instruction.method, instruction.url);
    const headers: Record<string, string> = { 'Content-Type': opts.mimeType, ...instruction.headers };
    for (const [name, value] of Object.entries(headers)) {
      // Browsers set Content-Length themselves and refuse to let scripts set it.
      if (name.toLowerCase() === 'content-length') continue;
      xhr.setRequestHeader(name, value);
    }
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && e.total > 0) opts.onProgress(e.loaded / e.total);
    };
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`Storage responded with ${xhr.status}`)));
    xhr.onerror = () => reject(new Error('Network error while uploading'));
    xhr.onabort = () => reject(Object.assign(new Error('Upload cancelled'), { name: 'AbortError' }));
    if (opts.signal.aborted) {
      xhr.abort();
      return;
    }
    opts.signal.addEventListener('abort', () => xhr.abort(), { once: true });
    xhr.send(blob);
  });
}
