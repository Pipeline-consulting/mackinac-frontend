import { useEffect, type ReactNode } from "react";
import { ThemeProvider } from "next-themes";
import { useNewUI } from "@/hooks/useNewUI";

/**
 * Turns the redesign's look on and off with the New UI switch (PIP-1561).
 *
 * Switch on: <html> gets the `new-ui` class, which src/index.css uses for the
 * new palette and font, and the light/dark choice in the sidebar applies.
 * Switch off: no class and always light, as the app was before the redesign.
 */
export function NewUITheme({ children }: { children: ReactNode }) {
  const { enabled } = useNewUI();

  useEffect(() => {
    document.documentElement.classList.toggle("new-ui", enabled);
    return () => document.documentElement.classList.remove("new-ui");
  }, [enabled]);

  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="light"
      enableSystem={false}
      forcedTheme={enabled ? undefined : "light"}
    >
      {children}
    </ThemeProvider>
  );
}
