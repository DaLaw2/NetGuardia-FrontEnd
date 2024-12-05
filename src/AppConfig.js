let httpProtocol = "http";
let websocketProtocol = "ws";
const hostname = "140.130.34.68";
const port = 40960;
const host = `${hostname}:${port}`;

export const urls = {
    bootTime: `${httpProtocol}://${host}/misc/boot_time`, // 新增 boot_time 的 HTTP URL
    latency: `${httpProtocol}://${host}/`, // 新增 latency 的 HTTP URL
};

export const websocketUrl = {
    ipv4FlowStats: (flow_type) => `${websocketProtocol}://${host}/monitor/websocket/ipv4/${flow_type}`,
    ipv6FlowStats: (flow_type) => `${websocketProtocol}://${host}/monitor/websocket/ipv6/${flow_type}`,
};

export const REFRESH_INTERVAL = 50000;
