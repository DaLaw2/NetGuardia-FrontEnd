import React from "react";
import "../styles/ErrorModal.css";

const ErrorModal = ({ onRetry, isSidebarCollapsed }) => {
    return (
        <div className={`error-modal ${isSidebarCollapsed ? "collapsed" : ""}`}>
            <div className="error-modal-content">
                <h2>Unable to connect</h2>
                <p>Please check your network or server status.</p>
                <button className="retry-button" onClick={onRetry}>
                    Reconnect
                </button>
            </div>
        </div>
    );
};

export default ErrorModal;
