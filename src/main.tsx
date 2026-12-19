import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./ui/App.tsx";
import { watchForNewVersion } from "./ui/app-update.ts";
import { startEditorSession } from "./ui/editor-session.ts";
import "./ui/fonts/fonts.css";
import "./ui/theme.css";

const root = document.getElementById("root");
if (!root) throw new Error("Missing #root element in index.html");

watchForNewVersion(navigator.serviceWorker);
const session = startEditorSession();

createRoot(root).render(
  <StrictMode>
    <App session={session} />
  </StrictMode>,
);
