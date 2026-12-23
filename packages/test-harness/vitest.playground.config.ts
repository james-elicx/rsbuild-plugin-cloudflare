import path from "node:path";
import { defineConfig, mergeConfig } from "vitest/config";
import playgroundConfig from "../../workers-sdk/packages/vite-plugin-cloudflare/playground/vitest.config.e2e.ts";

/**
 * Runs the Vite plugin's playground suite against `rsbuild-plugin-cloudflare`.
 * `playground-serve.ts` translates each playground's Vite config, and the
 * playground setup uses it in place of Vite (see
 * `patches/0002-playground-pluggable-serve.patch`).
 */
export default mergeConfig(
	playgroundConfig,
	defineConfig({
		test: {
			root: path.resolve(
				import.meta.dirname,
				"../../workers-sdk/packages/vite-plugin-cloudflare/playground"
			),
			env: {
				CLOUDFLARE_VITE_PLAYGROUND_SERVE_MODULE: path.resolve(
					import.meta.dirname,
					"src/playground-serve.ts"
				),
			},
			// Individual tests of Vite-specific behaviour in otherwise portable specs.
			testNamePattern: new RegExp(
				`^(?!.*(${[
					// Asserts Vite's HMR log.
					"updates using HMR code in Worker entry file",
					// Vite detects changes to the Worker's exports with the module runner.
					"restarts dev server with updated exports when exports have changed",
					// Vite doesn't serve HTML from `publicDir` paths inside the root,
					// which the harness serves as a second public directory.
					"does not return HTML files in the public directory if the public directory is included in the path",
					// SWC lowers `using` declarations at every target.
					"keeps using declarations in the Worker build",
					// Reads the client entry from Vite's `assets/` output directory.
					"lowers using declarations in the client build",
					// Expects `@cloudflare/vite-plugin` as the Build Output's producer,
					// where the Rsbuild plugin records itself (the plugin's unit tests
					// check its root config).
					"emits a root config.json recording the producer and build context",
					// Asserts Vite's `server.fs.deny` 403s. Rsbuild doesn't serve files
					// from the project root, but the harness serves the root as a second
					// public directory (see `playground-serve.ts`), so in the harness
					// these files aren't denied.
					"denies access to sensitive files in dev",
				].join("|")}))`
			),
			exclude: [
				"**/node_modules/**",
				// Vite-specific features: child environments, the hot channel,
				// virtual modules, custom `buildApp`s, middleware mode, `bundledDev`,
				// the module runner's error overlay and prerendering (which needs
				// `buildApp`).
				"child-environment/**",
				"hot-channel/**",
				"virtual-modules/**",
				"main-resolution/__tests__/virtual-module-main/**",
				"custom-build-app/**",
				"multi-worker/__tests__/custom-build-app/**",
				"middleware-mode/**",
				"spa-with-api/__tests__/client-bundled-dev/**",
				"spa-with-api/__tests__/child-compiler/**",
				"errors/**",
				"prerendering/**",
				// Vite plugins and options without Rsbuild equivalents in the harness.
				// `module-resolution` loads its routes with Vite's `import.meta.glob`,
				// which Rspack doesn't support, and serves a virtual module with a Vite
				// plugin (`testDepPlugin`).
				"module-resolution/**",
				// Relies on Rollup's `preserveModules` to emit the module that the
				// Worker imports with a runtime path.
				"dynamic-import-paths/**",
				"node-compat/__tests__/worker-resolve-externals/**",
				"partyserver/**",
				// Restarts and observes the server through `viteServer.restart`,
				// expects errors for Vite's "ssr" environment, and asserts that the
				// old server survives a failed restart, whereas Rsbuild closes it
				// first. The Worker also evaluates `crypto.randomUUID()` at global
				// scope, which workerd only allows because the Vite module runner
				// evaluates modules lazily, as it lets the Worker run while a Durable
				// Object or Workflow declared in the config has no class yet (see the
				// README).
				"config-changes/**",
				// Containers aren't supported yet.
				"containers/**",
			],
			server: {
				deps: {
					// Loading `cloudflare.config.ts` relies on Node.js module hooks,
					// which Vitest's module runner bypasses.
					external: [/packages[/\\](config|rsbuild-plugin)[/\\]dist[/\\]/],
				},
			},
		},
	})
);
