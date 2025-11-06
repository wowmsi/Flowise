import { getRepository } from 'typeorm'
import { MalwareScanCleanupLog } from '../database/entities/MalwareScanCleanupLog'
import { FileScanStatus } from '../database/entities/FileScanStatus'
import { MalwareScanAuditService } from './malwareScanAudit.service'
import { ProcessingQueueService } from './processingQueue.service'
import { getMalwareScanConfig } from '../config/malwareScan.config'

export class CleanupJobService {
    /**
     * Run daily cleanup job
     */
    static async runDailyCleanup(): Promise<void> {
        console.log('[Malware Scan] Starting daily cleanup job...')

        try {
            // Cleanup old file scan records
            await this.cleanupOldFileScanRecords()

            // Cleanup old audit logs
            await this.cleanupOldAuditLogs()

            // Cleanup old processing queue entries
            await this.cleanupOldQueueEntries()

            // Cleanup expired queue entries
            await this.cleanupExpiredQueueEntries()

            console.log('[Malware Scan] Daily cleanup job completed successfully')
        } catch (error) {
            console.error('[Malware Scan] Daily cleanup job failed:', error)
            throw error
        }
    }

    /**
     * Cleanup old file scan records
     */
    private static async cleanupOldFileScanRecords(): Promise<void> {
        const config = getMalwareScanConfig()
        const repository = getRepository(FileScanStatus)
        const logRepository = getRepository(MalwareScanCleanupLog)

        const startedAt = new Date()

        try {
            // Soft delete old records
            const cutoffDate = new Date()
            cutoffDate.setDate(cutoffDate.getDate() - config.retentionDays)

            const result = await repository
                .createQueryBuilder()
                .update()
                .set({ deletedAt: new Date() })
                .where('created_at < :cutoffDate', { cutoffDate })
                .andWhere('deleted_at IS NULL')
                .andWhere('scan_status IN (:...statuses)', {
                    statuses: ['clean', 'approved_manual', 'rejected_manual']
                })
                .execute()

            const recordsDeleted = result.affected || 0

            const completedAt = new Date()

            // Log cleanup
            const cleanupLog = logRepository.create({
                cleanupType: 'file_scan_records',
                recordsDeleted,
                s3ObjectsDeleted: 0,
                startedAt,
                completedAt,
                status: 'success'
            })

            await logRepository.save(cleanupLog)

            console.log(`[Malware Scan] Soft deleted ${recordsDeleted} old file scan records`)
        } catch (error: any) {
            const completedAt = new Date()

            // Log failure
            const cleanupLog = logRepository.create({
                cleanupType: 'file_scan_records',
                recordsDeleted: 0,
                s3ObjectsDeleted: 0,
                startedAt,
                completedAt,
                status: 'failed',
                errorMessage: error.message
            })

            await logRepository.save(cleanupLog)

            throw error
        }
    }

    /**
     * Cleanup old audit logs
     */
    private static async cleanupOldAuditLogs(): Promise<void> {
        const logRepository = getRepository(MalwareScanCleanupLog)

        const startedAt = new Date()

        try {
            const recordsDeleted = await MalwareScanAuditService.cleanupOldLogs()

            const completedAt = new Date()

            // Log cleanup
            const cleanupLog = logRepository.create({
                cleanupType: 'audit_logs',
                recordsDeleted,
                s3ObjectsDeleted: 0,
                startedAt,
                completedAt,
                status: 'success'
            })

            await logRepository.save(cleanupLog)

            console.log(`[Malware Scan] Deleted ${recordsDeleted} old audit log records`)
        } catch (error: any) {
            const completedAt = new Date()

            // Log failure
            const cleanupLog = logRepository.create({
                cleanupType: 'audit_logs',
                recordsDeleted: 0,
                s3ObjectsDeleted: 0,
                startedAt,
                completedAt,
                status: 'failed',
                errorMessage: error.message
            })

            await logRepository.save(cleanupLog)

            throw error
        }
    }

    /**
     * Cleanup old processing queue entries
     */
    private static async cleanupOldQueueEntries(): Promise<void> {
        const config = getMalwareScanConfig()
        const logRepository = getRepository(MalwareScanCleanupLog)

        const startedAt = new Date()

        try {
            const recordsDeleted = await ProcessingQueueService.cleanupOld(config.retentionDays)

            const completedAt = new Date()

            // Log cleanup
            const cleanupLog = logRepository.create({
                cleanupType: 'processing_queue',
                recordsDeleted,
                s3ObjectsDeleted: 0,
                startedAt,
                completedAt,
                status: 'success'
            })

            await logRepository.save(cleanupLog)

            console.log(`[Malware Scan] Deleted ${recordsDeleted} old processing queue records`)
        } catch (error: any) {
            const completedAt = new Date()

            // Log failure
            const cleanupLog = logRepository.create({
                cleanupType: 'processing_queue',
                recordsDeleted: 0,
                s3ObjectsDeleted: 0,
                startedAt,
                completedAt,
                status: 'failed',
                errorMessage: error.message
            })

            await logRepository.save(cleanupLog)

            throw error
        }
    }

    /**
     * Cleanup expired queue entries
     */
    private static async cleanupExpiredQueueEntries(): Promise<void> {
        const logRepository = getRepository(MalwareScanCleanupLog)

        const startedAt = new Date()

        try {
            const recordsUpdated = await ProcessingQueueService.cleanupExpired()

            const completedAt = new Date()

            // Log cleanup
            const cleanupLog = logRepository.create({
                cleanupType: 'expired_queue_entries',
                recordsDeleted: recordsUpdated,
                s3ObjectsDeleted: 0,
                startedAt,
                completedAt,
                status: 'success'
            })

            await logRepository.save(cleanupLog)

            console.log(`[Malware Scan] Marked ${recordsUpdated} queue entries as expired`)
        } catch (error: any) {
            const completedAt = new Date()

            // Log failure
            const cleanupLog = logRepository.create({
                cleanupType: 'expired_queue_entries',
                recordsDeleted: 0,
                s3ObjectsDeleted: 0,
                startedAt,
                completedAt,
                status: 'failed',
                errorMessage: error.message
            })

            await logRepository.save(cleanupLog)

            throw error
        }
    }

    /**
     * Get cleanup logs
     */
    static async getCleanupLogs(limit: number = 30): Promise<MalwareScanCleanupLog[]> {
        const repository = getRepository(MalwareScanCleanupLog)

        return await repository.find({
            order: { completedAt: 'DESC' },
            take: limit
        })
    }

    /**
     * Schedule cleanup jobs (to be called from app initialization)
     */
    static scheduleCleanup(): NodeJS.Timeout {
        // Run daily at 2 AM
        const scheduledTime = this.getNextScheduledTime()
        const delay = scheduledTime.getTime() - Date.now()

        console.log(`[Malware Scan] Cleanup job scheduled for ${scheduledTime.toISOString()}`)

        return setTimeout(async () => {
            await this.runDailyCleanup()
            // Reschedule for next day
            this.scheduleCleanup()
        }, delay)
    }

    /**
     * Get next scheduled time (2 AM)
     */
    private static getNextScheduledTime(): Date {
        const now = new Date()
        const scheduled = new Date(now)
        scheduled.setHours(2, 0, 0, 0)

        // If 2 AM has passed today, schedule for tomorrow
        if (scheduled.getTime() <= now.getTime()) {
            scheduled.setDate(scheduled.getDate() + 1)
        }

        return scheduled
    }
}


