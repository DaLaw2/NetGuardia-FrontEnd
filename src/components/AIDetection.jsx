import React, { useContext, useEffect, useState } from "react";
import { WebsocketContext } from "../providers/WebSocketProvider";
import "../styles/AIDetection.css";

// 解析 AI 日誌數據的輔助函數
const parseAILogData = (rawData) => {
    try {
        // 確保 data 是字串，如果不是則轉換成字串
        const dataStr = typeof rawData === 'string' ? rawData : JSON.stringify(rawData);

        // 處理兩種可能的格式：JSON 字串或包含跳脫字元的字串
        let parsedData;
        if (dataStr.includes('\\')) {
            // 處理包含跳脫字元的字串
            // 先移除所有反斜線，然後嘗試解析
            const cleanedData = dataStr.replace(/\\/g, "");
            try {
                parsedData = JSON.parse(cleanedData);
            } catch (innerError) {
                // 如果解析失敗，嘗試按特定格式解析
                parsedData = parseManuallyFromString(dataStr);
            }
        } else {
            // 嘗試直接解析 JSON
            try {
                parsedData = JSON.parse(dataStr);
            } catch (innerError) {
                // 如果解析失敗，嘗試按特定格式解析
                parsedData = parseManuallyFromString(dataStr);
            }
        }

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

// 手動解析特定格式的字串
const parseManuallyFromString = (str) => {
    const result = {};
    // 移除前後大括號
    const cleanStr = str.replace(/^\{|\}$/g, '');

    // 分割各個欄位
    const fields = cleanStr.split(',');

    fields.forEach(field => {
        // 處理每個欄位
        const matches = field.match(/(\\?)(\w+)(\\?):(\\?)([^,]+)/);
        if (matches && matches.length >= 6) {
            const key = matches[2];
            const value = matches[5].trim().replace(/^\\|\\$/g, '').replace(/^"|"$/g, '');
            result[key] = value;
        }
    });

    return result;
};

// 創建空的日誌條目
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

const AIDetection = () => {
    const { getAiAlertStream } = useContext(WebsocketContext);
    const [logs, setLogs] = useState([]);
    const [activeDropdown, setActiveDropdown] = useState(null);

    useEffect(() => {
        if (!getAiAlertStream) {
            return;
        }

        // 訂閱 AI 警報數據流
        const subscription = getAiAlertStream().subscribe(rawData => {
            try {
                const logEntry = parseAILogData(rawData);
                setLogs(prevLogs => [logEntry, ...prevLogs.slice(0, 49)]); // 限制最多 50 筆日誌
            } catch (error) {
                console.error("Error processing AI alert data:", error);
            }
        });

        // 點擊頁面其他地方時關閉下拉選單
        const handleClickOutside = () => {
            setActiveDropdown(null);
        };

        document.addEventListener('click', handleClickOutside);

        return () => {
            subscription.unsubscribe();
            document.removeEventListener('click', handleClickOutside);
        };
    }, [getAiAlertStream]);

    // 處理按鈕點擊事件
    const handleButtonClick = (event, index) => {
        event.stopPropagation(); // 防止事件冒泡
        setActiveDropdown(activeDropdown === index ? null : index);
    };

    // 處理下拉選單選項點擊
    const handleOptionClick = (event, action, ip) => {
        event.stopPropagation(); // 防止事件冒泡

        // 根據選擇的操作執行相應的動作
        if (action === "blockSource") {
            alert(`Block source IP: ${ip}`);
            // 這裡可以添加實際的封鎖邏輯
        } else if (action === "blockDestination") {
            alert(`Deny access to destination IP: ${ip}`);
            // 這裡可以添加實際的禁止訪問邏輯
        }

        setActiveDropdown(null); // 關閉下拉選單
    };

    return (
        <div className="ai-container">
            <h2>AI Log</h2>
            <div className="log-container">
                {logs.length === 0 ? (
                    <p>No Log</p>
                ) : (
                    <ul>
                        {logs.map((log, index) => (
                            <li key={index} className="log-item">
                                <div className="log-content">
                                    <strong>[{log.timestamp}]</strong> {log.message} |
                                    Source：{log.source_ip}:{log.source_port} ➝ Destination：{log.destination_ip}:{log.destination_port}
                                </div>
                                <div className="log-actions">
                                    <button
                                        className="action-button"
                                        onClick={(e) => handleButtonClick(e, index)}
                                    >
                                        Operation
                                    </button>
                                    {activeDropdown === index && (
                                        <div className="dropdown-menu">
                                            <button
                                                onClick={(e) => handleOptionClick(e, "blockSource", log.source_ip)}
                                                className="dropdown-item"
                                            >
                                                Block source IP: {log.source_ip}
                                            </button>
                                            <button
                                                onClick={(e) => handleOptionClick(e, "blockDestination", log.destination_ip)}
                                                className="dropdown-item"
                                            >
                                                Deny access to destination IP: {log.destination_ip}
                                            </button>
                                        </div>
                                    )}
                                </div>
                            </li>
                        ))}
                    </ul>
                )}
            </div>
        </div>
    );
};

export default AIDetection;