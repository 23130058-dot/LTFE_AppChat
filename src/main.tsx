import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import "./index.css";
import "./styles/dark-theme.scss";
import App from "./App";

const savedTheme = localStorage.getItem("chat-theme");
document.documentElement.setAttribute("data-theme", savedTheme === "dark" ? "dark" : "light",);

createRoot(document.getElementById("root")!).render(
    <StrictMode>
        <BrowserRouter>
            <App />
        </BrowserRouter>
    </StrictMode>
);