import * as React from "react";

const THEME_STORAGE_KEY = "shikaku-solver:theme";

export function useTheme() {
  const [theme, setTheme] = React.useState<"light" | "dark">("light");

  React.useEffect(() => {
    const docTheme =
      document.documentElement.dataset.theme === "dark" ? "dark" : "light";
    setTheme(docTheme);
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

  return { theme, toggleTheme };
}
