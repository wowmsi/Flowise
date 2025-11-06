/* eslint-disable */
import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, ManyToOne, JoinColumn, Index } from 'typeorm'
import { FileScanStatus } from './FileScanStatus'

export type QueueStatus = 'pending' | 'processing' | 'completed' | 'failed' | 'cancelled' | 'expired'
export type OperationType = 'chat_message' | 'docstore_ingest' | 'dataset_import' | 'assistant_upload' | 'api_callback'

@Entity()
export class ProcessingQueue {
    @PrimaryGeneratedColumn('uuid')
    id: string

    @Column({ type: 'uuid' })
    @Index()
    fileScanId: string

    @ManyToOne(() => FileScanStatus, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'fileScanId' })
    fileScan: FileScanStatus

    @Column({ length: 50 })
    operationType: OperationType

    @Column({ type: 'jsonb' })
    operationData: Record<string, any>

    @Column({ length: 20, default: 'pending' })
    @Index()
    queueStatus: QueueStatus

    @Column({ length: 255, nullable: true })
    userId?: string

    @Column({ type: 'uuid', nullable: true })
    @Index()
    contextId?: string

    @CreateDateColumn()
    createdAt: Date

    @Column({ type: 'timestamp', nullable: true })
    executedAt?: Date

    @Column({ type: 'timestamp', nullable: true })
    completedAt?: Date

    @Column({ type: 'timestamp' })
    @Index()
    expiresAt: Date

    @Column({ type: 'int', default: 0 })
    retryCount: number

    @Column({ type: 'text', nullable: true })
    lastError?: string
}


