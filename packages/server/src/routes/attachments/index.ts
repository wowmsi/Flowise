import express from 'express'
import attachmentsController from '../../controllers/attachments'
import { getMulterStorage } from '../../utils'
import { malwareScanUploadMiddleware, validateFileSize } from '../../middlewares/malwareScanMiddleware'

const router = express.Router()

// CREATE - With malware scanning
router.post(
    '/:chatflowId/:chatId',
    validateFileSize,
    getMulterStorage().array('files'),
    malwareScanUploadMiddleware('chat'),
    attachmentsController.createAttachment
)

export default router
