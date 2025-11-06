import { getRepository, In } from 'typeorm'
import { ProcessingQueue, QueueStatus, OperationType } from '../database/entities/ProcessingQueue'
import { FileScanStatus } from '../database/entities/FileScanStatus'
import { MalwareScanAuditService } from './malwareScanAudit.service'

interface QueueEntryData {
    fileScanId: string
    operationType: OperationType
    operationData: Record<string, any>
    userId?: string
    contextId?: string
    expiresInMinutes?: number
}

export class ProcessingQueueService {
    /**
     * Create a new queue entry
     */
    static async createQueueEntry(data: QueueEntryData): Promise<ProcessingQueue> {
        const repository = getRepository(ProcessingQueue)

        const expiresAt = new Date()
        expiresAt.setMinutes(expiresAt.getMinutes() + (data.expiresInMinutes || 60))

        const queueEntry = repository.create({
            fileScanId: data.fileScanId,
            operationType: data.operationType,
            operationData: data.operationData,
            userId: data.userId || null,
            contextId: data.contextId || null,
            queueStatus: 'pending',
            expiresAt,
            retryCount: 0
        })

        const saved = await repository.save(queueEntry)

        // Log audit event
        await MalwareScanAuditService.logEvent({
            fileScanId: data.fileScanId,
            eventType: 'processing_started',
            eventData: {
                queueId: saved.id,
                operationType: data.operationType
            },
            userId: data.userId
        })

        return saved
    }

    /**
     * Get pending queue entries
     */
    static async getPendingEntries(limit: number = 100): Promise<ProcessingQueue[]> {
        const repository = getRepository(ProcessingQueue)

        return await repository.find({
            where: { queueStatus: 'pending' },
            order: { createdAt: 'ASC' },
            take: limit,
            relations: ['fileScan']
        })
    }

    /**
     * Execute a queue entry
     */
    static async executeQueueEntry(queueId: string): Promise<void> {
        const repository = getRepository(ProcessingQueue)

        const entry = await repository.findOne({
            where: { id: queueId },
            relations: ['fileScan']
        })

        if (!entry) {
            throw new Error(`Queue entry not found: ${queueId}`)
        }

        // Check if file scan is clean
        if (!['clean', 'approved_manual'].includes(entry.fileScan.scanStatus)) {
            throw new Error(`File scan not clean: ${entry.fileScan.scanStatus}`)
        }

        // Update status to processing
        entry.queueStatus = 'processing'
        entry.executedAt = new Date()
        await repository.save(entry)

        try {
            // Execute based on operation type
            await this.executeOperation(entry)

            // Mark as completed
            entry.queueStatus = 'completed'
            entry.completedAt = new Date()
            await repository.save(entry)

            // Log audit event
            await MalwareScanAuditService.logEvent({
                fileScanId: entry.fileScanId,
                eventType: 'processing_completed',
                eventData: {
                    queueId: entry.id,
                    operationType: entry.operationType
                },
                userId: entry.userId
            })
        } catch (error: any) {
            // Mark as failed
            entry.queueStatus = 'failed'
            entry.lastError = error.message
            entry.retryCount += 1
            await repository.save(entry)

            // Log audit event
            await MalwareScanAuditService.logEvent({
                fileScanId: entry.fileScanId,
                eventType: 'processing_failed',
                eventData: {
                    queueId: entry.id,
                    operationType: entry.operationType,
                    error: error.message,
                    retryCount: entry.retryCount
                },
                userId: entry.userId
            })

            throw error
        }
    }

    /**
     * Execute specific operation based on type
     */
    private static async executeOperation(entry: ProcessingQueue): Promise<void> {
        switch (entry.operationType) {
            case 'docstore_ingest':
                // The document store ingestion will be triggered automatically
                // when the file becomes available in production bucket
                // This is handled by the existing DocumentStore service
                break

            case 'dataset_import':
                // Dataset import operations
                // Trigger the dataset import process with the file
                break

            case 'chat_message':
                // Chat message file processing
                // The file is already linked to the message, processing happens automatically
                break

            case 'assistant_upload':
                // Assistant file upload processing
                break

            case 'api_callback':
                // API callback processing
                if (entry.operationData.callbackUrl) {
                    // Make HTTP callback to notify external system
                    // Implementation depends on requirements
                }
                break

            default:
                console.log(`Unknown operation type: ${entry.operationType}`)
        }
    }

    /**
     * Get queue entries by file scan ID
     */
    static async getByFileScanId(fileScanId: string): Promise<ProcessingQueue[]> {
        const repository = getRepository(ProcessingQueue)

        return await repository.find({
            where: { fileScanId },
            order: { createdAt: 'DESC' }
        })
    }

    /**
     * Get queue entries by context ID
     */
    static async getByContextId(contextId: string): Promise<ProcessingQueue[]> {
        const repository = getRepository(ProcessingQueue)

        return await repository.find({
            where: { contextId },
            order: { createdAt: 'DESC' }
        })
    }

    /**
     * Cancel a queue entry
     */
    static async cancelQueueEntry(queueId: string, reason?: string): Promise<void> {
        const repository = getRepository(ProcessingQueue)

        const entry = await repository.findOne({ where: { id: queueId } })

        if (!entry) {
            throw new Error(`Queue entry not found: ${queueId}`)
        }

        entry.queueStatus = 'cancelled'
        entry.lastError = reason || 'Cancelled by user'
        await repository.save(entry)

        // Log audit event
        await MalwareScanAuditService.logEvent({
            fileScanId: entry.fileScanId,
            eventType: 'processing_failed',
            eventData: {
                queueId: entry.id,
                reason: 'cancelled',
                message: reason
            },
            userId: entry.userId
        })
    }

    /**
     * Retry failed queue entries
     */
    static async retryFailed(maxRetries: number = 3): Promise<number> {
        const repository = getRepository(ProcessingQueue)

        const failedEntries = await repository.find({
            where: { queueStatus: 'failed' },
            order: { createdAt: 'ASC' }
        })

        let retriedCount = 0

        for (const entry of failedEntries) {
            if (entry.retryCount < maxRetries) {
                try {
                    await this.executeQueueEntry(entry.id)
                    retriedCount++
                } catch (error) {
                    console.error(`Failed to retry queue entry ${entry.id}:`, error)
                }
            }
        }

        return retriedCount
    }

    /**
     * Cleanup expired queue entries
     */
    static async cleanupExpired(): Promise<number> {
        const repository = getRepository(ProcessingQueue)

        const now = new Date()

        const result = await repository
            .createQueryBuilder()
            .update()
            .set({ queueStatus: 'expired' })
            .where('expires_at < :now', { now })
            .andWhere('queue_status = :status', { status: 'pending' })
            .execute()

        return result.affected || 0
    }

    /**
     * Delete old completed/failed entries
     */
    static async cleanupOld(daysOld: number = 30): Promise<number> {
        const repository = getRepository(ProcessingQueue)

        const cutoffDate = new Date()
        cutoffDate.setDate(cutoffDate.getDate() - daysOld)

        const result = await repository
            .createQueryBuilder()
            .delete()
            .where('created_at < :cutoffDate', { cutoffDate })
            .andWhere('queue_status IN (:...statuses)', {
                statuses: ['completed', 'failed', 'cancelled', 'expired']
            })
            .execute()

        return result.affected || 0
    }

    /**
     * Get queue statistics
     */
    static async getStatistics(): Promise<Record<string, any>> {
        const repository = getRepository(ProcessingQueue)

        const query = `
            SELECT 
                queue_status,
                operation_type,
                COUNT(*) as count,
                AVG(EXTRACT(EPOCH FROM (completed_at - executed_at))) as avg_duration_seconds
            FROM processing_queue
            GROUP BY queue_status, operation_type
            ORDER BY count DESC
        `

        const results = await repository.query(query)

        return {
            timestamp: new Date(),
            statistics: results
        }
    }
}


