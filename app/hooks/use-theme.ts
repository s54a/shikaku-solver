import * as React from "react";

const THEME_STORAGE_KEY = "shikaku-solver:theme";
const CONTRAST_STORAGE_KEY = "shikaku-solver:contrast";

export function useTheme() {
  const [theme, setTheme] = React.useState<"light" | "dark">("light");
  const [highContrast, setHighContrast] = React.useState(false);

  React.useEffect(() => {
    const docTheme =
      document.documentElement.dataset.theme === "dark" ? "dark" : "light";
    setTheme(docTheme);
    setHighContrast(document.documentElement.dataset.contrast === "high");
  }, []);

  const toggleTheme = React.useCallback(() => {
    setTheme((prev) => {
      const next = prev === "dark" ? "light" : "dark";
      document.documentElement.dataset.theme = next;
      document.documentElement.classList.toggle("dark", next === "dark");
      try {
        localStorage.setItem(THEME_STORAGE_KEY, next);
      } catch {
        // Ignore storage errors.
      }
      return next;
    });
  }, []);

  const toggleContrast = React.useCallback(() => {
    setHighContrast((prev) => {
      const next = !prev;
      document.documentElement.dataset.contrast = next ? "high" : "normal";
      try {
        localStorage.setItem(CONTRAST_STORAGE_KEY, next ? "high" : "normal");
      } catch {
        // Ignore storage errors.
      }
      return next;
    });
  }, []);

  return { theme, toggleTheme, highContrast, toggleContrast };
}
