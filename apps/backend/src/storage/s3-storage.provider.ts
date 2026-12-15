import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  CreateBucketCommand,
  DeleteObjectCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadBucketCommand,
  HeadObjectCommand,
  PutObjectCommand,
  PutPublicAccessBlockCommand,
  S3Client,
  S3ServiceException,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { APP_CONFIG, AppConfig } from '../config/env';
import { requestContext } from '../common/request-context';
import { ObjectHead, PresignedRequest, StorageProvider } from './storage.provider';

/** Any S3-compatible store (AWS S3, Cloudflare R2, SeaweedFS, MinIO…). */
@Injectable()
export class S3StorageProvider implements StorageProvider {
  private readonly logger = new Logger(S3StorageProvider.name);
  /** Talks to storage from the server. */
  private readonly client: S3Client;
  /** Only used to sign URLs handed to devices (the signature covers the Host header). */
  private readonly publicClient: S3Client;
  /** Signers for browser requests that arrived through the HTTPS gateway, keyed by origin. */
  private readonly gatewaySigners = new Map<string, S3Client>();
  private readonly baseConfig: ConstructorParameters<typeof S3Client>[0];
  private readonly bucket: string;
  /**
   * Signing for the HTTPS gateway origin only makes sense for a self-hosted store that the
   * gateway proxies (local development: Caddy → SeaweedFS). With AWS S3 (no S3_ENDPOINT) the
   * browser must talk to S3 itself, so links are always signed for S3.
   */
  private readonly gatewaySigning: boolean;

  constructor(@Inject(APP_CONFIG) config: AppConfig) {
    const base = {
      region: config.S3_REGION,
      forcePathStyle: config.S3_FORCE_PATH_STYLE,
      // Static keys when configured; otherwise the SDK's default chain (EC2 instance role, env, …).
      ...(config.S3_ACCESS_KEY_ID && config.S3_SECRET_ACCESS_KEY
        ? { credentials: { accessKeyId: config.S3_ACCESS_KEY_ID, secretAccessKey: config.S3_SECRET_ACCESS_KEY } }
        : {}),
      // Only add checksums when an operation requires one (better compatibility with non-AWS stores
      // and keeps presigned PUTs free of checksum query parameters).
      requestChecksumCalculation: 'WHEN_REQUIRED' as const,
      responseChecksumValidation: 'WHEN_REQUIRED' as const,
    };
    this.client = new S3Client({ ...base, endpoint: config.S3_ENDPOINT });
    this.publicClient = new S3Client({ ...base, endpoint: config.S3_PUBLIC_ENDPOINT ?? config.S3_ENDPOINT });
    this.baseConfig = base;
    this.bucket = config.S3_BUCKET;
    this.gatewaySigning = Boolean(config.S3_ENDPOINT);
  }

  /**
   * The S3 signature covers the Host header, so sign with the host this client will actually
   * call: the HTTPS gateway origin the browser used (same origin as the page, so its certificate
   * is already accepted), otherwise the public endpoint phones use. With AWS S3 there is no
   * gateway route to storage, so always sign for S3.
   */
  private signerFor(): S3Client {
    const origin = this.gatewaySigning ? requestContext()?.gatewayOrigin : undefined;
    if (!origin) return this.publicClient;
    let signer = this.gatewaySigners.get(origin);
    if (!signer) {
      signer = new S3Client({ ...this.baseConfig, endpoint: origin });
      this.gatewaySigners.set(origin, signer);
    }
    return signer;
  }

  async presignPut(
    key: string,
    opts: { contentType: string; contentLength: number; expiresInSeconds: number },
  ): Promise<PresignedRequest> {
    const command = new PutObjectCommand({
      Bucket: this.bucket,
      Key: key,
      ContentType: opts.contentType,
      ContentLength: opts.contentLength,
    });
    const url = await getSignedUrl(this.signerFor(), command, {
      expiresIn: opts.expiresInSeconds,
      signableHeaders: new Set(['content-type', 'content-length']),
    });
    return {
      url,
      method: 'PUT',
      headers: { 'Content-Type': opts.contentType, 'Content-Length': String(opts.contentLength) },
      expiresAt: new Date(Date.now() + opts.expiresInSeconds * 1000),
    };
  }

  async presignGet(
    key: string,
    opts: { expiresInSeconds: number; downloadFileName?: string; internal?: boolean },
  ): Promise<PresignedRequest> {
    const command = new GetObjectCommand({
      Bucket: this.bucket,
      Key: key,
      ResponseContentDisposition: opts.downloadFileName
        ? `attachment; filename="${opts.downloadFileName.replace(/[^\w.-]/g, '_')}"`
        : undefined,
    });
    const url = await getSignedUrl(opts.internal ? this.client : this.signerFor(), command, {
      expiresIn: opts.expiresInSeconds,
    });
    return { url, method: 'GET', headers: {}, expiresAt: new Date(Date.now() + opts.expiresInSeconds * 1000) };
  }

  async head(key: string): Promise<ObjectHead | null> {
    try {
      const r = await this.client.send(new HeadObjectCommand({ Bucket: this.bucket, Key: key }));
      return { sizeBytes: Number(r.ContentLength ?? 0), contentType: r.ContentType ?? null, etag: r.ETag?.replace(/"/g, '') ?? null };
    } catch (err) {
      if (isNotFound(err)) return null;
      throw err;
    }
  }

  async getRange(key: string, length: number): Promise<Buffer> {
    const r = await this.client.send(new GetObjectCommand({ Bucket: this.bucket, Key: key, Range: `bytes=0-${length - 1}` }));
    const bytes = await r.Body!.transformToByteArray();
    return Buffer.from(bytes.subarray(0, length));
  }

  async getObject(key: string): Promise<Buffer> {
    const r = await this.client.send(new GetObjectCommand({ Bucket: this.bucket, Key: key }));
    return Buffer.from(await r.Body!.transformToByteArray());
  }

  async put(key: string, body: Buffer, contentType: string): Promise<void> {
    await this.client.send(new PutObjectCommand({ Bucket: this.bucket, Key: key, Body: body, ContentType: contentType }));
  }

  async delete(key: string): Promise<void> {
    await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
  }

  async deleteMany(keys: string[]): Promise<void> {
    for (let i = 0; i < keys.length; i += 1000) {
      const chunk = keys.slice(i, i + 1000);
      if (chunk.length === 1) {
        await this.delete(chunk[0]);
        continue;
      }
      await this.client.send(
        new DeleteObjectsCommand({ Bucket: this.bucket, Delete: { Objects: chunk.map((Key) => ({ Key })), Quiet: true } }),
      );
    }
  }

  async ensureBucket(): Promise<void> {
    try {
      await this.client.send(new HeadBucketCommand({ Bucket: this.bucket }));
      return;
    } catch (err) {
      if (!isNotFound(err)) throw err;
    }
    // No ACL is set, so the bucket is private (only signed requests can read or write).
    await this.client.send(new CreateBucketCommand({ Bucket: this.bucket }));
    try {
      await this.client.send(
        new PutPublicAccessBlockCommand({
          Bucket: this.bucket,
          PublicAccessBlockConfiguration: {
            BlockPublicAcls: true,
            IgnorePublicAcls: true,
            BlockPublicPolicy: true,
            RestrictPublicBuckets: true,
          },
        }),
      );
    } catch {
      // Not every S3-compatible store implements public-access blocks; buckets are private by default.
    }
    this.logger.log({ bucket: this.bucket }, 'Created storage bucket');
  }

  async ping(): Promise<void> {
    await this.client.send(new HeadBucketCommand({ Bucket: this.bucket }));
  }
}

function isNotFound(err: unknown): boolean {
  if (err instanceof S3ServiceException) {
    return err.$metadata?.httpStatusCode === 404 || err.name === 'NotFound' || err.name === 'NoSuchKey' || err.name === 'NoSuchBucket';
  }
  return false;
}
