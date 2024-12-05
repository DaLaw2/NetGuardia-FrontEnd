import React from "react";
import ReactDOM from "react-dom/client"; // 修正這行
import App from "./App";
import "./index.css";
import '@fortawesome/fontawesome-free/css/all.min.css';

ReactDOM.createRoot(document.getElementById("root")).render(
    <React.StrictMode>
        <App />
    </React.StrictMode>
);
