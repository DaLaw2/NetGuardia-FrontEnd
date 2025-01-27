import React from "react";
import { BrowserRouter as Router } from "react-router-dom";
import { ErrorBoundary } from "react-error-boundary";
import { WebSocketProvider } from "./providers/WebSocketProvider";
import { AccessControlProvider } from "./providers/AccessControlProvider"; // 引入 AccessControlProvider
import Sidebar from "./components/Sidebar";
import ErrorDialog from "./components/ErrorDialog";

const App = () => {
    return (
        <ErrorBoundary FallbackComponent={ErrorDialog}>
            <WebSocketProvider>
                <AccessControlProvider> {/* 包裹需要使用 AccessControlContext 的部分 */}
                    <Router>
                        <div className="app-container">
                            <Sidebar />
                        </div>
                    </Router>
                </AccessControlProvider>
            </WebSocketProvider>
        </ErrorBoundary>
    );
};

export default App;
