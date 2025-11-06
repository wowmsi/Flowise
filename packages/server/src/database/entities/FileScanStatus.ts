/* eslint-disable */
import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn, Index } from 'typeorm'

export type ScanStatus = 'pending' | 'scanning' | 'clean' | 'malware' | 'error' | 'timeout' | 'approved_manual' | 'rejected_manual'
export type UploadContext = 'chat' | 'docstore' | 'dataset' | 'assistant' | 'api' | 'tool'

@Entity()
export class FileScanStatus {
    @PrimaryGeneratedColumn('uuid')
    id: string

    @Column({ unique: true, length: 500 })
    @Index()
    fileKey: string

    @Column({ type: 'uuid', nullable: true })
    @Index()
    contextId?: string

    @Column({ length: 255, nullable: true })
    @Index()
    userId?: string

    @Column({ length: 255, nullable: true })
    @Index()
    orgId?: string

    @Column({ length: 255 })
    originalFilename: string

    @Column({ type: 'bigint' })
    fileSize: number

    @Column({ length: 100, nullable: true })
    mimeType?: string

    @Column({ length: 50 })
    uploadContext: UploadContext

    @Column({ length: 20, default: 'pending' })
    @Index()
    scanStatus: ScanStatus

    @CreateDateColumn()
    @Index()
    scanInitiatedAt: Date

    @Column({ type: 'timestamp', nullable: true })
    scanCompletedAt?: Date

    @Column({ type: 'int', nullable: true })
    scanDurationMs?: number

    @Column({ length: 255, nullable: true })
    guarddutyFindingId?: string

    @Column({ type: 'text', nullable: true })
    guarddutyFindingArn?: string

    @Column('text', { array: true, nullable: true })
    threatNames?: string[]

    @Column({ length: 20, nullable: true })
    threatSeverity?: string

    @Column({ length: 255, nullable: true })
    stagingBucket?: string

    @Column({ length: 500, nullable: true })
    stagingKey?: string

    @Column({ length: 255, nullable: true })
    productionBucket?: string

    @Column({ length: 500, nullable: true })
    productionKey?: string

    @Column({ length: 255, nullable: true })
    quarantineBucket?: string

    @Column({ length: 500, nullable: true })
    quarantineKey?: string

    @Column({ length: 255, nullable: true })
    manualReviewBy?: string

    @Column({ type: 'timestamp', nullable: true })
    manualReviewAt?: Date

    @Column({ type: 'text', nullable: true })
    manualReviewReason?: string

    @Column({ type: 'text', nullable: true })
    errorMessage?: string

    @Column({ type: 'int', default: 0 })
    retryCount: number

    @CreateDateColumn()
    createdAt: Date

    @UpdateDateColumn()
    updatedAt: Date

    @Column({ type: 'timestamp', nullable: true })
    deletedAt?: Date
}


