import path from "node:path"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vitest/config"

export default defineConfig({
	plugins: [react()],
	test: {
		// Domain tests run in node. Component tests opt into the DOM with a
		// `// @vitest-environment jsdom` docblock at the top of the file.
		environment: "node",
		include: ["src/**/*.test.ts", "src/**/*.test.tsx"],
		setupFiles: ["./vitest.setup.ts"],
		// Component tests that open a real select or drawer with userEvent take
		// several seconds when the whole suite runs in parallel.
		testTimeout: 20_000,
	},
	resolve: {
		alias: {
			"@": path.resolve(__dirname, "src"),
		},
	},
})
