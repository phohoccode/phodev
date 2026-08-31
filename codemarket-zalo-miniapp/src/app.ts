// ZaUI stylesheet
import "zmp-ui/zaui.css";
// Tailwind layers and the small set of global/ZaUI exceptions.
import "@/css/globals.css";

// React core
import React from "react";
import { createRoot } from "react-dom/client";

// Mount the app
import MiniApp from "@/app/app";

// Expose app configuration
import appConfig from "../app-config.json";

if (!window.APP_CONFIG) {
  window.APP_CONFIG = appConfig;
}

const root = createRoot(document.getElementById("app")!);
root.render(React.createElement(MiniApp));
