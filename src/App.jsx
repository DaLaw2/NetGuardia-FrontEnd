import React from "react";
import { BrowserRouter as Router } from "react-router-dom";
import Sidebar from "./components/Sidebar";
import MainContent from "./components/MainContent";
import { ManagementProvider } from "./providers/ManagementProvider";
import "./styles/App.css";

const App = () => {
    return (
        <ManagementProvider>
            <Router>
                <div className="app-container">
                    <Sidebar />
                </div>
            </Router>
        </ManagementProvider>
    );
};

export default App;
