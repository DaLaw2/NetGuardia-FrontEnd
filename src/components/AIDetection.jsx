import React, {useContext, useEffect, useState} from "react";
import {WebsocketContext} from "../providers/WebSocketProvider";
import "../styles/AIDetection.css";


const parseAILogData = (rawData) => {
    try {
        const dataStr = typeof rawData === 'string' ? rawData : JSON.stringify(rawData);

        let parsedData;
        if (dataStr.includes('\\')) {
            const cleanedData = dataStr.replace(/\\/g, "");
            try {
                parsedData = JSON.parse(cleanedData);
            } catch (innerError) {
                parsedData = parseManuallyFromString(dataStr);
            }
        } else {
            try {
                parsedData = JSON.parse(dataStr);
            } catch (innerError) {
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
    const {getAiAlertStream} = useContext(WebsocketContext);
    const [logs, setLogs] = useState([]);
    const [activeDropdown, setActiveDropdown] = useState(null);

    useEffect(() => {
        if (!getAiAlertStream) {
            return;
        }

        const subscription = getAiAlertStream().subscribe(rawData => {
            try {
                const logEntry = parseAILogData(rawData);
                setLogs(prevLogs => [logEntry, ...prevLogs.slice(0, 49)]);
            } catch (error) {
                console.error("Error processing AI alert data:", error);
            }
        });

        const handleClickOutside = () => {
            setActiveDropdown(null);
        };

        document.addEventListener('click', handleClickOutside);

        return () => {
            subscription.unsubscribe();
            document.removeEventListener('click', handleClickOutside);
        };
    }, [getAiAlertStream]);

    const handleButtonClick = (event, index) => {
        event.stopPropagation();
        setActiveDropdown(activeDropdown === index ? null : index);
    };

    const handleOptionClick = (event, action, ip) => {
        event.stopPropagation();

        if (action === "blockSource") {
            alert(`Block source IP: ${ip}`);
        } else if (action === "blockDestination") {
            alert(`Deny access to destination IP: ${ip}`);
        }

        setActiveDropdown(null);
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
                                    Source：{log.source_ip}:{log.source_port} ➝
                                    Destination：{log.destination_ip}:{log.destination_port}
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