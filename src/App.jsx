import React from "react";
import { BrowserRouter as Router } from "react-router-dom";
import Sidebar from "./components/Sidebar";
import {ErrorBoundary} from "react-error-boundary";
import { WebSocketProvider } from "./providers/WebSocketProvider.jsx";
import "./styles/App.css";
import ErrorDialog from "./components/ErrorDialog.jsx";

const App = () => {
    return (<ErrorBoundary FallbackComponent={ErrorDialog}>
        <WebSocketProvider>
            <Router>
                <div className="app-container">
                    <Sidebar />
                </div>
            </Router>
        </WebSocketProvider>
    </ErrorBoundary>);
};

export default App;
