import { defineConfig } from "vitest/config";
import { mcpApps } from "./mcp-apps";

export default defineConfig({
	plugins: [mcpApps()],
	test: { include: ["src/**/*.test.ts"] },
});
