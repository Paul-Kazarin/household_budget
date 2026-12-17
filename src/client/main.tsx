import { createRoot } from "react-dom/client";
import { App } from "./Tabs";
import { installSessionGuard } from "./sessionGuard";
import { applyTheme, loadTheme } from "./themes";
installSessionGuard();
applyTheme(loadTheme(), false); // before the first paint, so there is no flash of the wrong colours
createRoot(document.getElementById("root")!).render(<App />);
