// ai detection types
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
    rf_score: number
    ensemble_score: number
}

export interface PriorityInfo {
    color: string
    bgColor: string
    icon: any
    label: string
}
