// traffic map types

export interface MapPoint {
    id: string;
    ip: string;
    latitude: number;
    longitude: number;
    bytes: number;
    packets: number;
    country: string;
    type: 'source' | 'destination';
}

export interface MapConfig {
    center: [number, number];
    zoom: number;
    minZoom: number,
    maxZoom: number,
    scrollZoom: boolean,
    boxZoom: boolean,
    doubleClickZoom: boolean,
    touchZoomRotate: boolean,
    dragRotate: boolean,
    pitchWithRotate: boolean,
    renderWorldCopies: boolean
}
