// ai detection types
interface AlertLog {
    timestamp: string
    message: string
    source_ip: string
    source_port: string
    destination_ip: string
    destination_port: string
    classification: string
    priority: string
    protocol: string
    signature_id: string
}

interface PriorityInfo {
    color: string
    bgColor: string
    icon: any
    label: string
}

interface NotificationProps {
    message: string
    type: 'success' | 'error' | 'warning' | 'info'
    onClose: () => void
}

interface AlertDetailsProps {
    log: AlertLog
    onClose: () => void
    showNotification: (message: string, type?: 'success' | 'error' | 'warning' | 'info') => void
}

interface AlertItemProps {
    log: AlertLog
    index: number
    onClick: (index: number) => void
}

interface FilterButtonProps {
    isActive: boolean
    onClick: () => void
    children: React.ReactNode
    className?: string
    activeClassName?: string
    activeHoverClassName?: string
}

export type { AlertLog, PriorityInfo, NotificationProps, AlertDetailsProps, AlertItemProps, FilterButtonProps }
