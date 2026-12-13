import { Inject, Logger } from '@nestjs/common';
import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { PrismaService } from '../prisma/prisma.service';
import { STORAGE_PROVIDER, StorageProvider } from '../storage/storage.provider';
import { ACCOUNT_QUEUE, AccountJobs, AccountPurgeJob } from '../queue/queues';

/** Permanently removes an account (after the recovery window): stored objects first, then rows. */
@Processor(ACCOUNT_QUEUE)
export class AccountPurgeProcessor extends WorkerHost {
  private readonly logger = new Logger(AccountPurgeProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(STORAGE_PROVIDER) private readonly storage: StorageProvider,
  ) {
    super();
  }

  async process(job: Job): Promise<string> {
    if (job.name !== AccountJobs.PURGE) return 'ignored';
    return this.purge((job.data as AccountPurgeJob).userId);
  }

  async purge(userId: string): Promise<string> {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { status: true } });
    if (!user) return 'already-purged';
    if (user.status !== 'PENDING_DELETION') return 'cancelled'; // restored during the recovery window

    const childIds = (await this.prisma.childProfile.findMany({ where: { ownerId: userId }, select: { id: true } })).map((c) => c.id);
    const letterWhere = { OR: [{ childId: { in: childIds } }, { authorId: userId }] };
    // Letter-attached media is always an asset of the letter's child uploaded by its author, so it
    // is covered here; listed explicitly so purge never depends on that invariant.
    const assets = await this.prisma.mediaAsset.findMany({
      where: {
        OR: [{ childId: { in: childIds } }, { uploaderId: userId }, { letterAttachments: { some: { letter: letterWhere } } }],
      },
      select: { id: true, storageKey: true, thumbnailKey: true, previewKey: true },
    });
    // Resolved to ids up front: the letter clause above stops matching once links are deleted.
    const assetWhere = { OR: [{ childId: { in: childIds } }, { uploaderId: userId }, { id: { in: assets.map((a) => a.id) } }] };

    // 1. Storage objects (idempotent; safe to retry).
    await this.storage.deleteMany(
      assets.flatMap((a) => [a.storageKey, a.thumbnailKey, a.previewKey]).filter((k): k is string => !!k),
    );

    // 2. Rows, children-first so Restrict relations never block.
    await this.prisma.$transaction(async (tx) => {
      const memoryWhere = { OR: [{ childId: { in: childIds } }, { authorId: userId }] };
      await tx.memoryAttachment.deleteMany({ where: { OR: [{ memory: memoryWhere }, { mediaAsset: assetWhere }] } });
      // Letter → ChildProfile/User are onDelete: Restrict, so letters (and their attachment links)
      // must go before children and the user.
      await tx.letterAttachment.deleteMany({ where: { OR: [{ letter: letterWhere }, { mediaAsset: assetWhere }] } });
      await tx.memory.deleteMany({ where: memoryWhere }); // cascades tags, shares, album/milestone links
      await tx.letter.deleteMany({ where: letterWhere });
      await tx.album.deleteMany({ where: { childId: { in: childIds } } });
      await tx.milestone.deleteMany({ where: { childId: { in: childIds } } });
      await tx.mediaAsset.deleteMany({ where: assetWhere }); // cascades transcripts
      await tx.childProfile.deleteMany({ where: { id: { in: childIds } } }); // cascades tags, members, invitations
      await tx.user.delete({ where: { id: userId } }); // cascades sessions, codes, prefs, notifications…
    });
    this.logger.log({ userId, assets: assets.length }, 'Account purged');
    return 'purged';
  }
}
