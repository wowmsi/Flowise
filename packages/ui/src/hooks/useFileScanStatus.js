import { useState, useEffect, useCallback, useRef } from 'react'
import malwareScanApi from '@/api/malwarescan'

/**
 * Custom hook for polling file scan status
 * @param {string} fileKey - The file key to poll
 * @param {Object} options - Configuration options
 * @param {number} options.pollingInterval - Polling interval in ms (default: 2000)
 * @param {boolean} options.enabled - Whether to enable polling (default: true)
 * @param {function} options.onComplete - Callback when scan completes
 * @returns {Object} Scan status and utility functions
 */
export const useFileScanStatus = (fileKey, options = {}) => {
    const {
        pollingInterval = 2000,
        enabled = true,
        onComplete
    } = options

    const [status, setStatus] = useState(null)
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState(null)
    const intervalRef = useRef(null)
    const previousStatusRef = useRef(null)

    const fetchStatus = useCallback(async () => {
        if (!fileKey || !enabled) return

        try {
            const response = await malwareScanApi.getScanStatus(fileKey)
            const data = response.data

            setStatus(data)
            setLoading(false)
            setError(null)

            // Check if scan completed
            const completedStatuses = ['clean', 'malware', 'approved_manual', 'rejected_manual', 'error', 'timeout']
            
            if (completedStatuses.includes(data.scanStatus)) {
                // Stop polling
                if (intervalRef.current) {
                    clearInterval(intervalRef.current)
                    intervalRef.current = null
                }

                // Call onComplete callback if status changed
                if (previousStatusRef.current !== data.scanStatus && onComplete) {
                    onComplete(data)
                }
            }

            previousStatusRef.current = data.scanStatus
        } catch (err) {
            console.error('Error fetching scan status:', err)
            setError(err.message || 'Failed to fetch scan status')
            setLoading(false)

            // Stop polling on error
            if (intervalRef.current) {
                clearInterval(intervalRef.current)
                intervalRef.current = null
            }
        }
    }, [fileKey, enabled, onComplete])

    useEffect(() => {
        if (!fileKey || !enabled) return

        // Initial fetch
        fetchStatus()

        // Start polling
        intervalRef.current = setInterval(fetchStatus, pollingInterval)

        // Cleanup on unmount
        return () => {
            if (intervalRef.current) {
                clearInterval(intervalRef.current)
            }
        }
    }, [fileKey, enabled, pollingInterval, fetchStatus])

    // Stop polling manually
    const stopPolling = useCallback(() => {
        if (intervalRef.current) {
            clearInterval(intervalRef.current)
            intervalRef.current = null
        }
    }, [])

    // Resume polling manually
    const resumePolling = useCallback(() => {
        if (!intervalRef.current && fileKey && enabled) {
            intervalRef.current = setInterval(fetchStatus, pollingInterval)
        }
    }, [fileKey, enabled, pollingInterval, fetchStatus])

    // Derived states
    const isScanning = status?.scanStatus === 'pending' || status?.scanStatus === 'scanning'
    const isClean = status?.scanStatus === 'clean' || status?.scanStatus === 'approved_manual'
    const isMalware = status?.scanStatus === 'malware' || status?.scanStatus === 'rejected_manual'
    const hasError = status?.scanStatus === 'error' || status?.scanStatus === 'timeout'
    const isComplete = !isScanning && !loading

    return {
        status,
        loading,
        error,
        isScanning,
        isClean,
        isMalware,
        hasError,
        isComplete,
        stopPolling,
        resumePolling,
        refetch: fetchStatus
    }
}

/**
 * Custom hook for polling multiple file scan statuses
 * @param {string[]} fileKeys - Array of file keys to poll
 * @param {Object} options - Configuration options
 * @returns {Object} Batch scan status and utility functions
 */
export const useBatchFileScanStatus = (fileKeys = [], options = {}) => {
    const {
        pollingInterval = 2000,
        enabled = true,
        onComplete
    } = options

    const [statuses, setStatuses] = useState({})
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState(null)
    const intervalRef = useRef(null)

    const fetchStatuses = useCallback(async () => {
        if (!fileKeys.length || !enabled) return

        try {
            const response = await malwareScanApi.getBatchStatus(fileKeys)
            const results = response.data.results

            const statusMap = {}
            results.forEach((result) => {
                statusMap[result.fileKey] = result
            })

            setStatuses(statusMap)
            setLoading(false)
            setError(null)

            // Check if all scans completed
            const allComplete = results.every((result) => {
                const completedStatuses = ['clean', 'malware', 'approved_manual', 'rejected_manual', 'error', 'timeout']
                return completedStatuses.includes(result.scanStatus)
            })

            if (allComplete) {
                // Stop polling
                if (intervalRef.current) {
                    clearInterval(intervalRef.current)
                    intervalRef.current = null
                }

                if (onComplete) {
                    onComplete(statusMap)
                }
            }
        } catch (err) {
            console.error('Error fetching batch scan status:', err)
            setError(err.message || 'Failed to fetch scan status')
            setLoading(false)

            if (intervalRef.current) {
                clearInterval(intervalRef.current)
                intervalRef.current = null
            }
        }
    }, [fileKeys, enabled, onComplete])

    useEffect(() => {
        if (!fileKeys.length || !enabled) return

        // Initial fetch
        fetchStatuses()

        // Start polling
        intervalRef.current = setInterval(fetchStatuses, pollingInterval)

        // Cleanup on unmount
        return () => {
            if (intervalRef.current) {
                clearInterval(intervalRef.current)
            }
        }
    }, [fileKeys.join(','), enabled, pollingInterval, fetchStatuses])

    return {
        statuses,
        loading,
        error,
        refetch: fetchStatuses
    }
}

export default useFileScanStatus


