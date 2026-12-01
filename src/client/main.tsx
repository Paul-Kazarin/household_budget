import { createRoot } from "react-dom/client";
import { App } from "./App";
import { installSessionGuard } from "./sessionGuard";
installSessionGuard();
createRoot(document.getElementById("root")!).render(<App />);
