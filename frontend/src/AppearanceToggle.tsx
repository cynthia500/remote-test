import { Moon, Sun } from "lucide-react";

export default function AppearanceToggle() {
  function toggle() {
    const root = document.documentElement;
    const next = root.dataset.appearance === "day" ? "night" : "day";
    root.dataset.appearance = next;
    try {
      localStorage.setItem("sk-appearance", next);
    } catch {
      // The current page can still switch themes without storage.
    }
  }

  return (
    <button type="button" className="appearance-toggle" onClick={toggle}
      aria-label="切换日间或夜间模式" title="切换日间或夜间模式">
      <Moon className="appearance-moon" size={18} aria-hidden="true" />
      <Sun className="appearance-sun" size={18} aria-hidden="true" />
    </button>
  );
}
