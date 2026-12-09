import { createRoot } from "react-dom/client";
import App from "./App.jsx";
import { initStore } from "./lib/store.js";
import "./styles.css";
import "./fit.css";

initStore();
createRoot(document.getElementById("root")).render(<App />);
