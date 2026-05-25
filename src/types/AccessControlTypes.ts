import type { Component } from 'vue'

export interface AccessControlItem {
    ip: string
    ports: (string | number)[]
}

export interface StatsCardProps {
    title: string
    value: number
    icon: Component
    color: string
}
