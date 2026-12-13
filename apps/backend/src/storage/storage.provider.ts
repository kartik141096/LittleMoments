// Storage abstraction: services depend on this interface (injected via STORAGE_PROVIDER),
// so S3 / R2 / GCS-compatible providers can be swapped by configuration.

export const STORAGE_PROVIDER = Symbol('STORAGE_PROVIDER');

export interface PresignedRequest {
  url: string;
  method: 'PUT' | 'GET';
  headers: Record<string, string>;
  expiresAt: Date;
}

export interface ObjectHead {
  sizeBytes: number;
  contentType: string | null;
  etag: string | null;
}

export interface StorageProvider {
  /** Upload URL bound to an exact Content-Type and Content-Length (both are signed). */
  presignPut(key: string, opts: { contentType: string; contentLength: number; expiresInSeconds: number }): Promise<PresignedRequest>;
  /** Download URL; `downloadFileName` adds `Content-Disposition: attachment`. */
  presignGet(key: string, opts: { expiresInSeconds: number; downloadFileName?: string; internal?: boolean }): Promise<PresignedRequest>;
  /** null when the object does not exist. */
  head(key: string): Promise<ObjectHead | null>;
  /** First `length` bytes of an object (for file-signature checks). */
  getRange(key: string, length: number): Promise<Buffer>;
  getObject(key: string): Promise<Buffer>;
  put(key: string, body: Buffer, contentType: string): Promise<void>;
  delete(key: string): Promise<void>;
  deleteMany(keys: string[]): Promise<void>;
  /** Creates the bucket (private) if it does not exist. Development only. */
  ensureBucket(): Promise<void>;
  /** Cheap reachability check for /health. */
  ping(): Promise<void>;
}
