let httpProtocol = "http";
let websocketProtocol = "ws";
const hostname = "140.130.34.68";
const port = 40960;
const host = `${hostname}:${port}`;

export const urls = {
    bootTime: `${httpProtocol}://${host}/misc/boot_time`, // 新增 boot_time 的 HTTP URL
    access_control: {
        ipv4: {
            white_list: `${httpProtocol}://${host}/control/access_control/ipv4/source/white_list`,
            black_list: `${httpProtocol}://${host}/control/access_control/ipv4/source/black_list`,
        },
        ipv6: {
            white_list: `${httpProtocol}://${host}/control/access_control/ipv6/source/white_list`,
            black_list: `${httpProtocol}://${host}/control/access_control/ipv6/source/black_list`,
        }
    }
};


export const websocketUrl = {
    ipv4FlowStats: (direction, flow_direction, timeType) =>
        `${websocketProtocol}://${host}/statistics/websocket/ipv4/${direction}/${flow_direction}/${timeType}`,
    ipv6FlowStats: (direction, flow_direction, timeType) =>
        `${websocketProtocol}://${host}/statistics/websocket/ipv6/${direction}/${flow_direction}/${timeType}`,
    aiAlert: `${websocketProtocol}://${host}/ai/websocket/alert`
};

export const REFRESH_INTERVAL = 50000;
