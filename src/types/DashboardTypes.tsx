// dashboard types
interface TrendDataPoint {
    time: string
    value: number
}

interface TrendData {
    ingressSource: TrendDataPoint[]
    egressSource: TrendDataPoint[]
}

interface TrafficData {
    ipv4: {
        ingressSource: number
        egressSource: number
    }
    ipv6: {
        ingressSource: number
        egressSource: number
    }
}

interface UpdateControlProps {
    updateInterval: number;
    setUpdateInterval: (value: number) => void;
    isPaused: boolean;
    setIsPaused: (value: boolean) => void;
    lastUpdateTime: Date | null;
    connectionStatus: string;
}

interface EChartsComponentProps {
    data: TrendData
    title: string
    type: 'ipv4' | 'ipv6'
    isPaused: boolean
}

export type { TrendDataPoint, TrendData, TrafficData, UpdateControlProps, EChartsComponentProps }