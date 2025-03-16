import React, { useContext, useEffect, useState, useCallback, useMemo } from "react";
import { WebsocketContext } from "../providers/WebSocketProvider";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faShield, faCircleExclamation, faFilter, faCheck, faUserShield, faChevronDown, faCirclePlus } from "@fortawesome/free-solid-svg-icons";
import { putData, deleteData } from "../utils/connectionUtils";
import { urls } from "../AppConfig";
import "../styles/AIDetection.css";

// 建立基本的空日誌項
const createEmptyLogEntry = () => ({
    timestamp: "N/A",
    message: "Error parsing log data",
    source_ip: "Unknown",
    source_port: "Unknown",
    destination_ip: "Unknown",
    destination_port: "Unknown",
    classification: "Unknown",
    priority: "Unknown",
    protocol: "Unknown",
    signature_id: "Unknown"
});

// 從字符串手動解析
const parseManuallyFromString = (str) => {
    const result = {};
    const cleanStr = str.replace(/^\{|\}$/g, '');
    const fields = cleanStr.split(',');

    fields.forEach(field => {
        const matches = field.match(/(\\?)(\w+)(\\?):(\\?)([^,]+)/);
        if (matches && matches.length >= 6) {
            const key = matches[2];
            const value = matches[5].trim().replace(/^\\|\\$/g, '').replace(/^"|"$/g, '');
            result[key] = value;
        }
    });

    return result;
};

// 解析 AI 日誌數據
const parseAILogData = (rawData) => {
    try {
        const dataStr = typeof rawData === 'string' ? rawData : JSON.stringify(rawData);
        let parsedData;

        try {
            parsedData = JSON.parse(dataStr);
        } catch (initialError) {
            if (dataStr.includes('\\')) {
                try {
                    const cleanedData = dataStr.replace(/\\/g, "");
                    parsedData = JSON.parse(cleanedData);
                } catch (innerError) {
                    parsedData = parseManuallyFromString(dataStr);
                }
            } else {
                parsedData = parseManuallyFromString(dataStr);
            }
        }

        // 確保返回一個標準化格式的物件
        return {
            timestamp: parsedData.timestamp || "N/A",
            message: parsedData.message || "No message",
            source_ip: parsedData.source_ip || "Unknown",
            source_port: parsedData.source_port || "Unknown",
            destination_ip: parsedData.destination_ip || "Unknown",
            destination_port: parsedData.destination_port || "Unknown",
            classification: parsedData.classification || "Unknown",
            priority: parsedData.priority || "Unknown",
            protocol: parsedData.protocol || "Unknown",
            signature_id: parsedData.signature_id || "Unknown"
        };
    } catch (error) {
        console.error("AI WebSocket 資料解析錯誤：", error, "原始資料：", rawData);
        return createEmptyLogEntry();
    }
};

// 根據優先級獲取對應的顏色和圖標
const getPriorityInfo = (priority) => {
    const level = typeof priority === 'string' ? parseInt(priority, 10) : priority;

    switch (level) {
        case 1:
            return { color: '#e53e3e', bgColor: 'rgba(229, 62, 62, 0.1)', icon: faCircleExclamation, label: 'Critical' };
        case 2:
            return { color: '#dd6b20', bgColor: 'rgba(221, 107, 32, 0.1)', icon: faCircleExclamation, label: 'High' };
        case 3:
            return { color: '#d69e2e', bgColor: 'rgba(214, 158, 46, 0.1)', icon: faCircleExclamation, label: 'Medium' };
        case 4:
            return { color: '#38a169', bgColor: 'rgba(56, 161, 105, 0.1)', icon: faCircleExclamation, label: 'Low' };
        default:
            return { color: '#718096', bgColor: 'rgba(113, 128, 150, 0.1)', icon: faCircleExclamation, label: 'Unknown' };
    }
};

// 警報詳情組件
const AlertDetails = ({ log, onClose, showNotification }) => {
    const priorityInfo = getPriorityInfo(log.priority);

    // 判斷 IP 是 IPv4 還是 IPv6
    const isIPv6Source = log.source_ip.includes(':');
    const isIPv6Dest = log.destination_ip.includes(':');

    // 處理添加到黑名單
    const handleBlockIP = (ip, port, isSource, blockAllPorts = false) => {
        const isIPv6 = isSource ? isIPv6Source : isIPv6Dest;
        const formattedIp = isIPv6 ? `[${ip}]` : ip;
        const listType = "black_list";
        const url = isIPv6
            ? urls.access_control.ipv6[listType]
            : urls.access_control.ipv4[listType];

        const portToSend = blockAllPorts ? "0" : port;
        const displayPort = blockAllPorts ? "*" : port;

        putData(
            url,
            `${formattedIp}:${portToSend}`,
            () => {
                showNotification(`已成功添加到黑名單: ${ip}:${displayPort}`, "success");
            },
            (error) => {
                showNotification(`添加到黑名單失敗: ${error.message}`, "error");
            }
        );
    };

    // 處理添加到白名單
    const handleAllowIP = (ip, port, isSource, allowAllPorts = false) => {
        const isIPv6 = isSource ? isIPv6Source : isIPv6Dest;
        const formattedIp = isIPv6 ? `[${ip}]` : ip;
        const listType = "white_list";
        const url = isIPv6
            ? urls.access_control.ipv6[listType]
            : urls.access_control.ipv4[listType];

        const portToSend = allowAllPorts ? "0" : port;
        const displayPort = allowAllPorts ? "*" : port;

        putData(
            url,
            `${formattedIp}:${portToSend}`,
            () => {
                showNotification(`已成功添加到白名單: ${ip}:${displayPort}`, "success");
            },
            (error) => {
                showNotification(`添加到白名單失敗: ${error.message}`, "error");
            }
        );
    };

    // 處理各按鈕點擊事件
    const handleBlockSource = () => {
        handleBlockIP(log.source_ip, log.source_port, true);
    };

    const handleBlockSourceAllPorts = () => {
        handleBlockIP(log.source_ip, log.source_port, true, true);
    };

    const handleBlockDestination = () => {
        handleBlockIP(log.destination_ip, log.destination_port, false);
    };

    const handleBlockDestinationAllPorts = () => {
        handleBlockIP(log.destination_ip, log.destination_port, false, true);
    };

    const handleAllowSource = () => {
        handleAllowIP(log.source_ip, log.source_port, true);
    };

    const handleAllowSourceAllPorts = () => {
        handleAllowIP(log.source_ip, log.source_port, true, true);
    };

    const handleAllowDestination = () => {
        handleAllowIP(log.destination_ip, log.destination_port, false);
    };

    const handleAllowDestinationAllPorts = () => {
        handleAllowIP(log.destination_ip, log.destination_port, false, true);
    };

    return (
        <div className="alert-details">
            <div className="alert-details-header">
                <h3>Alert Details</h3>
                <button className="close-button" onClick={onClose}>×</button>
            </div>
            <div className="alert-details-content">
                <div className="alert-details-row">
                    <span className="detail-label">Timestamp:</span>
                    <span className="detail-value">{log.timestamp}</span>
                </div>
                <div className="alert-details-row">
                    <span className="detail-label">Message:</span>
                    <span className="detail-value">{log.message}</span>
                </div>
                <div className="alert-details-row">
                    <span className="detail-label">Priority:</span>
                    <span className="detail-value priority-badge" style={{ backgroundColor: priorityInfo.bgColor, color: priorityInfo.color }}>
                        {priorityInfo.label} ({log.priority})
                    </span>
                </div>
                <div className="alert-details-section">
                    <h4>Connection Details</h4>
                    <div className="connection-details">
                        <div className="endpoint source">
                            <div className="endpoint-title">Source</div>
                            <div className="endpoint-ip">{log.source_ip}</div>
                            <div className="endpoint-port">Port: {log.source_port}</div>
                        </div>
                        <div className="connection-arrow">→</div>
                        <div className="endpoint destination">
                            <div className="endpoint-title">Destination</div>
                            <div className="endpoint-ip">{log.destination_ip}</div>
                            <div className="endpoint-port">Port: {log.destination_port}</div>
                        </div>
                    </div>
                </div>
                <div className="alert-details-section">
                    <h4>Classification Details</h4>
                    <div className="alert-details-row">
                        <span className="detail-label">Classification:</span>
                        <span className="detail-value">{log.classification}</span>
                    </div>
                    <div className="alert-details-row">
                        <span className="detail-label">Protocol:</span>
                        <span className="detail-value">{log.protocol}</span>
                    </div>
                    <div className="alert-details-row">
                        <span className="detail-label">Signature ID:</span>
                        <span className="detail-value">{log.signature_id}</span>
                    </div>
                </div>

                <div className="alert-details-section">
                    <h4>IP Management</h4>
                    <div className="ip-management-actions">
                        <div className="ip-action-group">
                            <h5>Source IP: {log.source_ip}</h5>
                            <div className="action-buttons">
                                <button className="block-source-btn action-btn" onClick={handleBlockSource}>
                                    <FontAwesomeIcon icon={faFilter} />
                                    Block Port {log.source_port}
                                </button>
                                <button className="block-source-btn action-btn" onClick={handleBlockSourceAllPorts}>
                                    <FontAwesomeIcon icon={faFilter} />
                                    Block All Ports
                                </button>
                                <button className="allow-source-btn action-btn" onClick={handleAllowSource}>
                                    <FontAwesomeIcon icon={faCheck} />
                                    Allow Port {log.source_port}
                                </button>
                                <button className="allow-source-btn action-btn" onClick={handleAllowSourceAllPorts}>
                                    <FontAwesomeIcon icon={faCheck} />
                                    Allow All Ports
                                </button>
                            </div>
                        </div>

                        <div className="ip-action-group">
                            <h5>Destination IP: {log.destination_ip}</h5>
                            <div className="action-buttons">
                                <button className="block-dest-btn action-btn" onClick={handleBlockDestination}>
                                    <FontAwesomeIcon icon={faFilter} />
                                    Block Port {log.destination_port}
                                </button>
                                <button className="block-dest-btn action-btn" onClick={handleBlockDestinationAllPorts}>
                                    <FontAwesomeIcon icon={faFilter} />
                                    Block All Ports
                                </button>
                                <button className="allow-dest-btn action-btn" onClick={handleAllowDestination}>
                                    <FontAwesomeIcon icon={faCheck} />
                                    Allow Port {log.destination_port}
                                </button>
                                <button className="allow-dest-btn action-btn" onClick={handleAllowDestinationAllPorts}>
                                    <FontAwesomeIcon icon={faCheck} />
                                    Allow All Ports
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

// 警報項目組件
const AlertItem = ({ log, index, onClick }) => {
    const priorityInfo = getPriorityInfo(log.priority);

    const handleClick = () => {
        onClick(index);
    };

    return (
        <div className="alert-item" onClick={handleClick}>
            <div className="alert-priority" style={{ backgroundColor: priorityInfo.bgColor }}>
                <FontAwesomeIcon icon={priorityInfo.icon} style={{ color: priorityInfo.color }} />
            </div>
            <div className="alert-content">
                <div className="alert-header">
                    <span className="alert-timestamp">{log.timestamp}</span>
                    <span className="alert-classification">{log.classification}</span>
                </div>
                <div className="alert-message">{log.message}</div>
                <div className="alert-connection">
                    <span className="connection-source">{log.source_ip}:{log.source_port}</span>
                    <span className="connection-arrow">→</span>
                    <span className="connection-destination">{log.destination_ip}:{log.destination_port}</span>
                </div>
            </div>
        </div>
    );
};

// 主要 AI 監測組件
const AIDetection = () => {
    const { getAiAlertStream } = useContext(WebsocketContext);
    const [logs, setLogs] = useState([]);
    const [selectedLogIndex, setSelectedLogIndex] = useState(null);
    const [filterStatus, setFilterStatus] = useState("all"); // all, high, medium, low
    const [notification, setNotification] = useState(null);

    // 添加通知功能
    const showNotification = useCallback((message, type = "success") => {
        setNotification({ message, type });
        setTimeout(() => {
            setNotification(null);
        }, 3000);
    }, []);

    // 處理新的警報數據
    const processNewLogData = useCallback((rawData) => {
        try {
            const logEntry = parseAILogData(rawData);
            setLogs(prevLogs => [logEntry, ...prevLogs.slice(0, 199)]); // 保留最近的200條記錄
        } catch (error) {
            console.error("Error processing AI alert data:", error);
        }
    }, []);

    // 設置 WebSocket 訂閱
    useEffect(() => {
        if (!getAiAlertStream) return;

        const subscription = getAiAlertStream().subscribe(processNewLogData);

        return () => {
            subscription.unsubscribe();
        };
    }, [getAiAlertStream, processNewLogData]);

    // 過濾後的日誌數據
    const filteredLogs = useMemo(() => {
        if (filterStatus === "all") return logs;

        return logs.filter(log => {
            const priority = parseInt(log.priority, 10);

            switch (filterStatus) {
                case "critical":
                    return priority === 1;
                case "high":
                    return priority === 2;
                case "medium":
                    return priority === 3;
                case "low":
                    return priority === 4;
                default:
                    return true;
            }
        });
    }, [logs, filterStatus]);

    // 處理點擊警報項
    const handleAlertClick = useCallback((index) => {
        setSelectedLogIndex(index);
    }, []);

    // 關閉詳情面板
    const handleCloseDetails = useCallback(() => {
        setSelectedLogIndex(null);
    }, []);

    // 處理切換過濾狀態
    const handleFilterChange = useCallback((status) => {
        setFilterStatus(status);
    }, []);

    // 渲染空狀態
    const renderEmptyState = useMemo(() => (
        <div className="empty-state">
            <FontAwesomeIcon icon={faShield} className="empty-icon" />
            <p>No alerts detected</p>
            <span>Alerts will appear here when detected by the system</span>
        </div>
    ), []);

    return (
        <div className="security-detection">
            {notification && (
                <div className={`notification ${notification.type}`}>
                    <span>{notification.message}</span>
                    <button onClick={() => setNotification(null)} className="notification-close">×</button>
                </div>
            )}

            <div className="security-header">
                <div className="security-title">
                    <FontAwesomeIcon icon={faUserShield} className="security-icon" />
                    <h2>Network Security Alerts</h2>
                </div>
                <div className="filter-controls">
                    <button
                        className={`filter-btn ${filterStatus === "all" ? "active" : ""}`}
                        onClick={() => handleFilterChange("all")}
                    >
                        All
                    </button>
                    <button
                        className={`filter-btn critical ${filterStatus === "critical" ? "active" : ""}`}
                        onClick={() => handleFilterChange("critical")}
                    >
                        Critical
                    </button>
                    <button
                        className={`filter-btn high ${filterStatus === "high" ? "active" : ""}`}
                        onClick={() => handleFilterChange("high")}
                    >
                        High
                    </button>
                    <button
                        className={`filter-btn medium ${filterStatus === "medium" ? "active" : ""}`}
                        onClick={() => handleFilterChange("medium")}
                    >
                        Medium
                    </button>
                    <button
                        className={`filter-btn low ${filterStatus === "low" ? "active" : ""}`}
                        onClick={() => handleFilterChange("low")}
                    >
                        Low
                    </button>
                </div>
            </div>

            <div className="security-container">
                <div className={`alerts-panel ${selectedLogIndex !== null ? "with-details" : ""}`}>
                    <div className="alerts-header">
                        <h3>Recent Alerts</h3>
                        <span className="alerts-count">{filteredLogs.length} alerts</span>
                    </div>

                    <div className="alerts-list">
                        {filteredLogs.length === 0 ? (
                            renderEmptyState
                        ) : (
                            filteredLogs.map((log, index) => (
                                <AlertItem
                                    key={`alert-${index}`}
                                    log={log}
                                    index={index}
                                    onClick={handleAlertClick}
                                />
                            ))
                        )}
                    </div>
                </div>

                {selectedLogIndex !== null && (
                    <AlertDetails
                        log={logs[selectedLogIndex]}
                        onClose={handleCloseDetails}
                        showNotification={showNotification}
                    />
                )}
            </div>
        </div>
    );
};

export default AIDetection;