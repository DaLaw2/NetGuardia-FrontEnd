// access control types
export interface AccessControlItem {
    ip: string
    ports: (string | number)[]
}

export interface StatsCardProps {
    title: string
    value: number
    icon: any
    color: string
}
