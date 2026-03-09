import fs from 'fs';
import path from 'path';
import logger from '../lib/logger';

const cleanupLogger = logger.child({ service: 'media-cleanup' });
const MEDIA_DIR = path.join(__dirname, '../../public/media');
const RETENTION_DAYS = parseInt(process.env.MEDIA_RETENTION_DAYS || '7', 10);

export async function runMediaCleanup(): Promise<{ deleted: number; sizeFreedBytes: number }> {
    let deleted = 0;
    let sizeFreedBytes = 0;

    try {
        await fs.promises.access(MEDIA_DIR);
    } catch {
        cleanupLogger.info('Media directory does not exist, skipping cleanup');
        return { deleted, sizeFreedBytes };
    }

    const cutoffMs = Date.now() - RETENTION_DAYS * 24 * 60 * 60 * 1000;

    try {
        const files = await fs.promises.readdir(MEDIA_DIR);
        await Promise.allSettled(files.map(async (file) => {
            const filePath = path.join(MEDIA_DIR, file);
            try {
                const stat = await fs.promises.stat(filePath);
                if (stat.isFile() && stat.mtimeMs < cutoffMs) {
                    sizeFreedBytes += stat.size;
                    await fs.promises.unlink(filePath);
                    deleted++;
                }
            } catch (err: any) {
                cleanupLogger.warn({ file, err: err.message }, 'Failed to process file during cleanup');
            }
        }));

        if (deleted > 0) {
            const mbFreed = (sizeFreedBytes / 1024 / 1024).toFixed(2);
            cleanupLogger.info({ deleted, mbFreed, retentionDays: RETENTION_DAYS }, 'Media cleanup completed');
        } else {
            cleanupLogger.debug({ retentionDays: RETENTION_DAYS }, 'Media cleanup: no files to delete');
        }
    } catch (err: any) {
        cleanupLogger.error({ err: err.message }, 'Media cleanup failed');
    }

    return { deleted, sizeFreedBytes };
}

export async function getMediaDiskUsage(): Promise<{ files: number; totalBytes: number; totalMB: string }> {
    try {
        await fs.promises.access(MEDIA_DIR);
    } catch {
        return { files: 0, totalBytes: 0, totalMB: '0.00' };
    }

    try {
        const files = await fs.promises.readdir(MEDIA_DIR);
        let totalBytes = 0;
        let count = 0;
        await Promise.allSettled(files.map(async (file) => {
            try {
                const stat = await fs.promises.stat(path.join(MEDIA_DIR, file));
                if (stat.isFile()) {
                    totalBytes += stat.size;
                    count++;
                }
            } catch { }
        }));
        return { files: count, totalBytes, totalMB: (totalBytes / 1024 / 1024).toFixed(2) };
    } catch {
        return { files: 0, totalBytes: 0, totalMB: '0.00' };
    }
}
