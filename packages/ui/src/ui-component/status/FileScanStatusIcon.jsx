import PropTypes from 'prop-types'
import { Box, CircularProgress, Tooltip, IconButton } from '@mui/material'
import { IconCheck, IconAlertTriangle, IconShield, IconShieldX } from '@tabler/icons-react'

/**
 * File Scan Status Icon Component
 * Displays visual status indicator for malware scanning
 */
const FileScanStatusIcon = ({ scanStatus, size = 'medium', showTooltip = true, onClick }) => {
    const sizeMap = {
        small: 16,
        medium: 24,
        large: 32
    }

    const iconSize = sizeMap[size] || 24

    const getStatusConfig = () => {
        switch (scanStatus) {
            case 'pending':
            case 'scanning':
                return {
                    icon: <CircularProgress size={iconSize} sx={{ color: '#FFA500' }} />,
                    color: '#FFA500',
                    label: 'Scanning for malware...',
                    bgColor: 'rgba(255, 165, 0, 0.1)'
                }

            case 'clean':
            case 'approved_manual':
                return {
                    icon: <IconCheck size={iconSize} />,
                    color: '#4CAF50',
                    label: scanStatus === 'clean' ? 'Scan clean - No threats detected' : 'Manually approved by admin',
                    bgColor: 'rgba(76, 175, 80, 0.1)'
                }

            case 'malware':
            case 'rejected_manual':
                return {
                    icon: <IconShieldX size={iconSize} />,
                    color: '#F44336',
                    label: scanStatus === 'malware' ? 'Malware detected - File quarantined' : 'Rejected by admin',
                    bgColor: 'rgba(244, 67, 54, 0.1)'
                }

            case 'error':
            case 'timeout':
                return {
                    icon: <IconAlertTriangle size={iconSize} />,
                    color: '#FF9800',
                    label: scanStatus === 'error' ? 'Scan error - Manual review required' : 'Scan timeout - Manual review required',
                    bgColor: 'rgba(255, 152, 0, 0.1)'
                }

            default:
                return {
                    icon: <IconShield size={iconSize} />,
                    color: '#9E9E9E',
                    label: 'Unknown status',
                    bgColor: 'rgba(158, 158, 158, 0.1)'
                }
        }
    }

    const config = getStatusConfig()

    const iconContent = (
        <Box
            sx={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: iconSize + 8,
                height: iconSize + 8,
                borderRadius: '50%',
                backgroundColor: config.bgColor,
                color: config.color,
                cursor: onClick ? 'pointer' : 'default'
            }}
            onClick={onClick}
        >
            {config.icon}
        </Box>
    )

    if (showTooltip) {
        return (
            <Tooltip title={config.label} arrow placement="top">
                {onClick ? <IconButton size="small">{iconContent}</IconButton> : iconContent}
            </Tooltip>
        )
    }

    return onClick ? <IconButton size="small">{iconContent}</IconButton> : iconContent
}

FileScanStatusIcon.propTypes = {
    scanStatus: PropTypes.oneOf([
        'pending',
        'scanning',
        'clean',
        'malware',
        'error',
        'timeout',
        'approved_manual',
        'rejected_manual'
    ]).isRequired,
    size: PropTypes.oneOf(['small', 'medium', 'large']),
    showTooltip: PropTypes.bool,
    onClick: PropTypes.func
}

export default FileScanStatusIcon


