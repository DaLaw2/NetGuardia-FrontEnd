import type { Component } from 'vue'

export interface AlertLog {
    timestamp: number
    flow_key: string
    src_ip: string
    dst_ip: string
    src_port: number
    dst_port: number
    protocol: number
    is_attack: boolean
    attack_type: string
    confidence: number
    ae_score: number
    anomaly_score: number
    c2_score: number
    packet_count: number
    flow_duration_us: number
}

export interface PriorityInfo {
    color: string
    bgColor: string
    icon: Component
    label: string
}
