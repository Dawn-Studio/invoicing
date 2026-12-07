import { readdirSync } from "node:fs";
import { join } from "node:path";
import { build, type Plugin } from "vite";

/**
 * Builds the MCP App views in `src/mcp-app` (the invoice card Claude shows) into single,
 * self-contained HTML strings for the main process: `import { invoiceCardHtml } from
 * "virtual:mcp-apps"`. Hosts render them in a sandboxed iframe that can't load anything
 * else, so the script and styles are inlined. Used by the main build and by vitest.
 */

const ID = "virtual:mcp-apps";
const RESOLVED = `\0${ID}`;

export function mcpApps(): Plugin {
	let root = process.cwd();
	return {
		name: "mcp-apps",
		configResolved(config) {
			root = config.root;
		},
		resolveId(id) {
			return id === ID ? RESOLVED : undefined;
		},
		async load(id) {
			if (id !== RESOLVED) return undefined;
			const folder = join(root, "src/mcp-app");
			for (const file of readdirSync(folder)) this.addWatchFile(join(folder, file));
			const invoiceCard = await bundle(join(folder, "invoice-card.ts"), "Invoice");
			return `export const invoiceCardHtml = ${JSON.stringify(invoiceCard)};`;
		},
	};
}

async function bundle(entry: string, title: string): Promise<string> {
	const result = await build({
		configFile: false,
		logLevel: "warn",
		publicDir: false,
		define: { "process.env.NODE_ENV": JSON.stringify("production") },
		build: {
			write: false,
			minify: true,
			emptyOutDir: false,
			lib: {
				entry,
				formats: ["iife"],
				name: "McpApp",
				fileName: () => "app.js",
				cssFileName: "app",
			},
		},
	});
	const files = (Array.isArray(result) ? result : [result]).flatMap((output) =>
		"output" in output ? output.output : [],
	);
	const script = files.find((file) => file.type === "chunk");
	if (script?.type !== "chunk") throw new Error(`Couldn't build ${entry}`);
	const css = files
		.flatMap((file) => (file.type === "asset" && file.fileName.endsWith(".css") ? [file] : []))
		.map((file) => String(file.source))
		.join("\n");
	// A literal "</script" or "</style" inside would end the inline block early.
	const safe = (text: string, tag: string) =>
		text.replace(new RegExp(`</${tag}`, "gi"), `<\\/${tag}`);
	return [
		"<!doctype html>",
		'<html lang="en">',
		'<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">',
		`<title>${title}</title>`,
		`<style>${safe(css, "style")}</style></head>`,
		'<body><div id="root"></div>',
		`<script>${safe(script.code, "script")}</script>`,
		"</body></html>",
	].join("");
}
