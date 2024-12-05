import React from "react";
import { Routes, Route } from "react-router-dom";
import WebSocketPage from "./WebSocketPage";
import Dashboard from "./Dashboard"

const Home = () => <h2>Welcome to NetGuardia</h2>;

const MainContent = () => {
    return (
        <div className="main-content">
            <Routes>
                <Route path="/" element={<Dashboard />} />
                <Route path="/websocket" element={<WebSocketPage />} />
            </Routes>
        </div>
    );
};

export default MainContent;
