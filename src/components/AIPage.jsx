import React, { useContext, useEffect, useState } from "react";
import { WebsocketContext } from "../providers/WebSocketProvider";
import "../styles/AI.css";

const AIPage = () => {
    const { aiLogs, subscribe } = useContext(WebsocketContext);
    const [logs, setLogs] = useState(aiLogs);
    const [activeDropdown, setActiveDropdown] = useState(null);

    useEffect(() => {
        // 訂閱 WebSocketProvider 提供的 AI 日誌
        const unsubscribe = subscribe(({ key, data }) => {
            if (key === "ai") {
                setLogs((prevLogs) => [data, ...prevLogs.slice(0, 49)]);
            }
        });

        // 點擊頁面其他地方時關閉下拉選單
        const handleClickOutside = () => {
            setActiveDropdown(null);
        };

        document.addEventListener('click', handleClickOutside);

        return () => {
            unsubscribe();
            document.removeEventListener('click', handleClickOutside);
        };
    }, [subscribe]);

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
                                        operate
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

export default AIPage;