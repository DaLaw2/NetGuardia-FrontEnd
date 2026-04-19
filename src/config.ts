// Auto-detect protocol and host from browser location
const httpProtocol = window.location.protocol.replace(':', '')
const websocketProtocol = httpProtocol === 'https' ? 'wss' : 'ws'
const hostname = window.location.hostname
const port = window.location.port
export const host = port ? `${hostname}:${port}` : hostname
export const siteUrl = `${httpProtocol}://${host}`
const apiBase = `${httpProtocol}://${host}/api`
const wsBase = `${websocketProtocol}://${host}/ws`

export const urls = {
    auth: {
        login: `${apiBase}/auth/login`,
        register: `${apiBase}/auth/register`,
        me: `${apiBase}/auth/me`,
        changePassword: `${apiBase}/auth/change-password`,
        users: `${apiBase}/auth/users`,
        userById: (id: number) => `${apiBase}/auth/users/${id}`,
        userRole: (id: number) => `${apiBase}/auth/users/${id}/role`,
        userResetPassword: (id: number) => `${apiBase}/auth/users/${id}/reset-password`,
        groups: `${apiBase}/auth/groups`,
        groupById: (id: number) => `${apiBase}/auth/groups/${id}`,
        userGroups: (id: number) => `${apiBase}/auth/users/${id}/groups`,
    },
    acl: {
        ipv4: (direction: string, listType: string) =>
            `${apiBase}/acl/ipv4/${direction}/${listType}`,
        ipv6: (direction: string, listType: string) =>
            `${apiBase}/acl/ipv6/${direction}/${listType}`,
        geo: {
            blocked: `${apiBase}/acl/geo/blocked`,
            block: `${apiBase}/acl/geo/block`,
            unblock: `${apiBase}/acl/geo/unblock`,
        },
    },
    filter: {
        dns: {
            blacklist: `${apiBase}/filter/dns/blacklist`,
        },
        http: {
            ipv4: `${apiBase}/filter/http/ipv4`,
            ipv6: `${apiBase}/filter/http/ipv6`,
        },
        ssh: {
            ipv4: `${apiBase}/filter/ssh/ipv4`,
            ipv6: `${apiBase}/filter/ssh/ipv6`,
            whitelist: {
                status: `${apiBase}/filter/ssh/whitelist/status`,
                enable: `${apiBase}/filter/ssh/whitelist/enable`,
                disable: `${apiBase}/filter/ssh/whitelist/disable`,
                ipv4: `${apiBase}/filter/ssh/whitelist/ipv4`,
                ipv6: `${apiBase}/filter/ssh/whitelist/ipv6`,
            },
            blacklist: {
                ipv4: `${apiBase}/filter/ssh/blacklist/ipv4`,
                ipv6: `${apiBase}/filter/ssh/blacklist/ipv6`,
            },
        },
    },
    rateLimit: {
        config: `${apiBase}/rate-limit/config`,
    },
    stats: {
        flows: `${apiBase}/stats/flows`,
        topFlows: (n: number) => `${apiBase}/stats/flows/top/${n}`,
        summary: `${apiBase}/stats/summary`,
        drops: `${apiBase}/stats/drops`,
    },
    health: {
        metrics: `${apiBase}/health/metrics`,
        status: `${apiBase}/health/status`,
    },
    ml: {
        status: `${apiBase}/ml/status`,
        modelsCurrent: `${apiBase}/ml/models/current`,
        modelsUpload: `${apiBase}/ml/models/upload`,
    },
    fusion: {
        metrics: `${apiBase}/fusion/metrics`,
        explain: (srcIp: string) => `${apiBase}/fusion/explain/${encodeURIComponent(srcIp)}`,
    },
    flowTrace: {
        files: `${apiBase}/flow-trace/files`,
        download: (name: string) => `${apiBase}/flow-trace/download/${encodeURIComponent(name)}`,
    },
    byo: {
        featureRegistry: `${apiBase}/byo/feature-registry`,
    },
    system: {
        bootTime: `${apiBase}/system/boot-time`,
        enforceMode: `${apiBase}/system/enforce-mode`,
        xdpMode: `${apiBase}/system/xdp-mode`,
        config: `${apiBase}/system/config`,
        logLevel: `${apiBase}/system/log-level`,
        shutdown: `${apiBase}/system/shutdown`,
        restart: `${apiBase}/system/restart`,
    },
    soar: {
        playbooks: `${apiBase}/soar/playbooks`,
        playbook: (id: number) => `${apiBase}/soar/playbooks/${id}`,
        playbookToggle: (id: number) => `${apiBase}/soar/playbooks/${id}/toggle`,
        blocks: `${apiBase}/soar/blocks`,
        unblock: (id: number) => `${apiBase}/soar/blocks/${id}/unblock`,
        executions: `${apiBase}/soar/executions`,
        whitelist: `${apiBase}/soar/whitelist`,
        whitelistEntry: (ip: string) => `${apiBase}/soar/whitelist/${encodeURIComponent(ip)}`,
        dryRun: `${apiBase}/soar/dry-run`,
    },
    apiKeys: {
        list: `${apiBase}/api-keys`,
        generate: `${apiBase}/api-keys/generate`,
        revoke: (id: number) => `${apiBase}/api-keys/${id}`,
    },
    logs: {
        list: `${apiBase}/logs`,
        live: `${apiBase}/logs/live`,
        download: (filename: string) => `${apiBase}/logs/${filename}`,
    },
    audit: {
        list: `${apiBase}/audit`,
        verify: `${apiBase}/audit/verify`,
    },
    notifications: {
        telegramConfig: `${apiBase}/notifications/telegram/config`,
        telegramTest: `${apiBase}/notifications/telegram/test`,
        smtpTest: `${apiBase}/notifications/smtp/test`,
    },
    report: {
        generate: `${apiBase}/report/generate`,
        data: `${apiBase}/report/data`,
        send: `${apiBase}/report/send`,
    },
    setup: {
        status: `${apiBase}/setup/status`,
        interfaces: `${apiBase}/setup/interfaces`,
        complete: `${apiBase}/setup/complete`,
    },
} as const;

export const websocketUrl = {
    health: (token: string) => `${wsBase}/health?token=${token}`,
    alerts: (token: string) => `${wsBase}/alerts?token=${token}`,
    fusion: (token: string) => `${wsBase}/fusion?token=${token}`,
    flows: (token: string) => `${wsBase}/flows?token=${token}`,
    drops: (token: string) => `${wsBase}/drops?token=${token}`,
} as const;

export const REFRESH_INTERVAL = 50000;
