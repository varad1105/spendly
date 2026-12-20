import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// Vite config: the React plugin enables JSX/Fast Refresh, and the Tailwind
// plugin scans our source files and generates the CSS for the classes we use.
export default defineConfig({
  plugins: [react(), tailwindcss()],
});
