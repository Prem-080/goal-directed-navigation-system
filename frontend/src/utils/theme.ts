export const themeKey = "folio.workspace.theme";

const systemTheme = matchMedia("(prefers-color-scheme: dark)");
let currentTheme: string | null = null;
try {
  currentTheme = localStorage.getItem(themeKey);
} catch {
  /* Use system preference. */
}

export function applyTheme(theme: string | null) {
  currentTheme = theme;
  const isDark = theme === "dark" || (theme !== "light" && systemTheme.matches);
  document.documentElement.toggleAttribute("data-folio-dark", isDark);
}

applyTheme(currentTheme);
systemTheme.addEventListener("change", () => applyTheme(currentTheme));
window.addEventListener("storage", (event) => {
  if (event.key === themeKey || event.key === null)
    applyTheme(localStorage.getItem(themeKey));
});
