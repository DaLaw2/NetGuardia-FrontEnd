// ai detection types
export interface AlertLog {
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

export interface PriorityInfo {
    color: string
    bgColor: string
    icon: any
    label: string
}

export interface NotificationProps {
    message: string
    type: 'success' | 'error' | 'warning' | 'info'
    onClose: () => void
}

export interface AlertDetailsProps {
    log: AlertLog
    onClose: () => void
    showNotification: (message: string, type?: 'success' | 'error' | 'warning' | 'info') => void
}

export interface AlertItemProps {
    log: AlertLog
    index: number
    onClick: (index: number) => void
}

export interface FilterButtonProps {
    isActive: boolean
    onClick: () => void
    children: React.ReactNode
    className?: string
    activeClassName?: string
    activeHoverClassName?: string
}
