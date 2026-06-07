import React from "react";
import ReactDOM from "react-dom/client";

import "./styles.css";
import { App } from "./App";
import { initTheme } from "./lib/theme";
import { initAnalytics } from "./lib/analytics";

initTheme();
initAnalytics();

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
