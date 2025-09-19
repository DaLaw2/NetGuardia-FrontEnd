// access control types
interface AccessControlItem {
    ip: string
    ports: (string | number)[]
}

interface NotificationProps {
    message: string
    type: 'success' | 'error' | 'warning' | 'info'
    onClose: () => void
}

interface ModalProps {
    title: string
    children: React.ReactNode
    onClose: () => void
    onSubmit?: () => void
    submitLabel?: string
    submitDisabled?: boolean
}

interface ToggleButtonProps {
    isActive: boolean
    onClick: () => void
    children: React.ReactNode
    className?: string
}

interface StatsCardProps {
    title: string
    value: number
    icon: any
    color: string
}

export type {
    AccessControlItem,
    NotificationProps,
    ModalProps,
    ToggleButtonProps,
    StatsCardProps
}