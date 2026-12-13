import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/geist/wght.css";
import "@fontsource-variable/geist-mono/wght.css";
import "./web.css";
import { Web } from "./Web";
createRoot(document.getElementById("root")!).render(<StrictMode><Web /></StrictMode>);
