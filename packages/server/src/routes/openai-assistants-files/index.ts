import express from 'express'
import openaiAssistantsController from '../../controllers/openai-assistants'
import { getMulterStorage } from '../../utils'
import { malwareScanUploadMiddleware, validateFileSize } from '../../middlewares/malwareScanMiddleware'

const router = express.Router()

router.post('/download/', openaiAssistantsController.getFileFromAssistant)
router.post(
    '/upload/',
    validateFileSize,
    getMulterStorage().array('files'),
    malwareScanUploadMiddleware('assistant'),
    openaiAssistantsController.uploadAssistantFiles
)

export default router
