import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "electron-vite";
import { mcpApps } from "./mcp-apps";

export default defineConfig({
	main: { plugins: [mcpApps()] },
	preload: {},
	renderer: {
		plugins: [react(), tailwindcss()],
	},
});
