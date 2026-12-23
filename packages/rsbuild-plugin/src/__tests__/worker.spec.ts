import { once } from "node:events";
import * as fs from "node:fs";
import * as net from "node:net";
import * as path from "node:path";
import { text } from "node:stream/consumers";
import { readBuildOutput } from "@cloudflare/build-output-utils";
import { describe, onTestFinished, test, vi } from "vitest";
import {
	build,
	copyFixture,
	startDevServer,
	startPreviewServer,
	unsetNodeEnv,
	watchBuild,
} from "./helpers";
import type { RsbuildPlugin } from "@rsbuild/core";

/** Changes the entrypoint that the fixture's `cloudflare.config.ts` imports. */
function setEntrypoint(root: string, entrypoint: string) {
	const configPath = path.join(root, "cloudflare.config.ts");
	fs.writeFileSync(
		configPath,
		fs
			.readFileSync(configPath, "utf8")
			.replace('"./src/index.ts"', JSON.stringify(entrypoint))
	);
}

/** Adds `observability` to the Worker in the fixture's `cloudflare.config.ts`. */
function enableObservability(root: string, observability: string) {
	const configPath = path.join(root, "cloudflare.config.ts");
	fs.writeFileSync(
		configPath,
		fs
			.readFileSync(configPath, "utf8")
			.replace(
				"\t\tentrypoint,\n",
				`\t\tentrypoint,\n\t\tobservability: { ${observability} },\n`
			)
	);
}

describe("worker", () => {
	test("runs the Worker in workerd during dev", async ({ expect }) => {
		const url = await startDevServer(copyFixture("worker"));

		async function get(pathname: string): Promise<string> {
			return (await fetch(new URL(pathname, url))).text();
		}

		expect(await get("/")).toBe("Hello from rsbuild + workerd");
		expect(await get("/kv")).toBe("value");
		expect(await get("/node")).toBe("hello");
		expect(await get("/process")).toBe("object");
		expect(await get("/node-env")).toBe("development");
		expect(await get("/ssr")).toBe("true");
		expect(await get("/mode-condition")).toBe("development");
		expect(await get("/extensions")).toBe(".mts .cjs");
		expect(await get("/dynamic-import")).toBe("lazy chunk");
		expect(await get("/secret")).toBe("from-dev-vars");
	});

	test.for([
		{ entrypoint: "./src/index", description: "without its extension" },
		{ entrypoint: "~/index", description: "with an alias" },
	])(
		"resolves the Worker's entrypoint $description",
		async ({ entrypoint }, { expect }) => {
			const root = copyFixture("worker");
			setEntrypoint(root, entrypoint);
			const url = await startDevServer(root, {
				resolve: { alias: { "~": path.join(root, "src") } },
			});

			expect(await (await fetch(url)).text()).toBe(
				"Hello from rsbuild + workerd"
			);
		}
	);

	test("fails to start when the Worker's entrypoint doesn't resolve", async ({
		expect,
	}) => {
		const root = copyFixture("worker");
		setEntrypoint(root, "./src/missing");

		await expect(startDevServer(root)).rejects.toThrow(
			/^Failed to resolve Worker entrypoint ".+missing" for environment "cloudflare"$/
		);
	});

	test("starts the Worker once a Durable Object declared before its class is exported", async ({
		expect,
	}) => {
		const root = copyFixture("worker");
		const configPath = path.join(root, "cloudflare.config.ts");
		fs.writeFileSync(
			configPath,
			fs
				.readFileSync(configPath, "utf8")
				.replace(
					"\t\tenv: {\n",
					'\t\texports: { Counter: { type: "durable-object", storage: "sqlite" } },\n\t\tenv: {\n\t\t\tCOUNTER: bindings.durableObject({ worker: "rsbuild-worker", exportName: "Counter" }),\n'
				)
		);
		const url = await startDevServer(root);

		// The Worker's own exports run, so workerd can't start without the class.
		const response = await fetch(url);
		expect(response.status).toBe(500);
		expect(await response.text()).toContain("The Workers runtime failed");

		fs.appendFileSync(
			path.join(root, "src", "index.ts"),
			'\nexport { DurableObject as Counter } from "cloudflare:workers";\n'
		);
		await vi.waitFor(
			async () => {
				expect(await (await fetch(url)).text()).toBe(
					"Hello from rsbuild + workerd"
				);
			},
			{ timeout: 20_000, interval: 200 }
		);
	});

	test("runs the Worker when its default export is declared in `exports`", async ({
		expect,
	}) => {
		const root = copyFixture("worker");
		const configPath = path.join(root, "cloudflare.config.ts");
		fs.writeFileSync(
			configPath,
			fs
				.readFileSync(configPath, "utf8")
				.replace(
					"\t\tentrypoint,\n",
					'\t\tentrypoint,\n\t\texports: { default: { type: "worker", cache: { enabled: false } } },\n'
				)
		);
		const url = await startDevServer(root);

		expect(await (await fetch(url)).text()).toBe(
			"Hello from rsbuild + workerd"
		);
	});

	test("calls a Durable Object's `[onHibernate]` hook when it's evicted", async ({
		expect,
	}) => {
		const root = copyFixture("worker");
		fs.writeFileSync(
			path.join(root, "src", "hibernate.ts"),
			[
				'import { onHibernate } from "cloudflare:durable-objects";',
				'import { DurableObject } from "cloudflare:workers";',
				'import unsafe from "workerd:unsafe";',
				"export class Checkpoint extends DurableObject {",
				"	pending = 0;",
				"	increment(n: number) {",
				"		return (this.pending += n);",
				"	}",
				"	[onHibernate](info: { reason: string }) {",
				'		this.ctx.storage.kv.put("saved", this.pending);',
				'		this.ctx.storage.kv.put("reason", info.reason);',
				"	}",
				"	getState() {",
				"		return {",
				'			saved: this.ctx.storage.kv.get("saved"),',
				'			reason: this.ctx.storage.kv.get("reason"),',
				"			pending: this.pending,",
				"		};",
				"	}",
				"}",
				"export default {",
				"	async fetch(_request, env: { CHECKPOINT: DurableObjectNamespace<Checkpoint> }) {",
				'		const stub = env.CHECKPOINT.getByName("cp");',
				"		await stub.increment(5);",
				"		await unsafe.evict(stub);",
				"		return Response.json(await stub.getState());",
				"	},",
				"} satisfies ExportedHandler<any>;",
			].join("\n")
		);
		fs.writeFileSync(
			path.join(root, "cloudflare.config.ts"),
			[
				'import { bindings, defineConfig, exports } from "cf/config";',
				'import * as entrypoint from "./src/hibernate.ts" with { type: "cf-worker" };',
				"export default defineConfig({",
				"	worker: {",
				'		name: "hibernate",',
				"		entrypoint,",
				'		compatibilityDate: "2026-10-19",',
				'		compatibilityFlags: ["experimental", "unsafe_module"],',
				'		exports: { Checkpoint: exports.durableObject({ storage: "sqlite" }) },',
				"		env: {",
				'			CHECKPOINT: bindings.durableObject({ worker: "hibernate", exportName: "Checkpoint" }),',
				"		},",
				"	},",
				"});",
			].join("\n")
		);
		// `workerd:unsafe` (which evicts the Durable Object) isn't one of the
		// Cloudflare built-in modules, so, as Vite's `resolve.builtins` does in
		// upstream's test, make it external. The plugin only warns about it.
		const url = await startDevServer(root, {
			output: { externals: { "workerd:unsafe": "module workerd:unsafe" } },
		});

		expect(await (await fetch(url)).json()).toEqual({
			saved: 5,
			reason: "inactive",
			pending: 0,
		});
	});

	test("applies the Worker's environment config once", async ({ expect }) => {
		const rspackConfig = vi.fn();
		await startDevServer(copyFixture("worker"), {
			environments: {
				cloudflare: {
					output: { externals: ["external-module"] },
					tools: { rspack: rspackConfig },
				},
			},
		});

		expect(rspackConfig).toHaveBeenCalledOnce();
		const [config] = rspackConfig.mock.calls[0] ?? [];
		expect(
			config.externals.filter(
				(external: unknown) => external === "external-module"
			)
		).toHaveLength(1);
	});

	test("builds the Worker's entry as one module", async ({ expect }) => {
		const rspackConfig = vi.fn();
		await build(copyFixture("worker"), {
			environments: { cloudflare: { tools: { rspack: rspackConfig } } },
		});

		// Rspack's React Server Components support only looks for client
		// components from an entry's first module, so the Node.js compat globals
		// are imported by the Worker's entry module rather than before it.
		const [config] = rspackConfig.mock.calls[0] ?? [];
		const entries = Object.values(config.entry) as { import: string[] }[];
		expect(entries.map((entry) => entry.import.length)).toEqual([1]);
		const [entry = ""] = entries[0]?.import ?? [];
		expect(decodeURIComponent(entry)).toMatch(
			/^data:text\/javascript,import "virtual:cloudflare\/nodejs-global-inject\/.*import \* as mod from /s
		);
	});

	test("builds the Worker's entry in its environment's entry's layer", async ({
		expect,
	}) => {
		const rspackConfig = vi.fn();
		// As TanStack Start's React Server Components support configures its
		// server environment.
		await build(copyFixture("worker"), {
			environments: {
				cloudflare: {
					source: {
						entry: {
							index: {
								import: "./src/index.ts",
								layer: "server-side-rendering",
							},
						},
					},
					tools: { rspack: rspackConfig },
				},
			},
		});

		const [config] = rspackConfig.mock.calls[0] ?? [];
		expect(Object.values(config.entry)).toEqual([
			expect.objectContaining({ layer: "server-side-rendering" }),
		]);
	});

	test("reloads the Worker when its source changes", async ({ expect }) => {
		const root = copyFixture("worker");
		const url = await startDevServer(root);
		const lazyPath = path.join(root, "src", "lazy.ts");
		const dynamicImportUrl = new URL("/dynamic-import", url);

		expect(await (await fetch(dynamicImportUrl)).text()).toBe("lazy chunk");

		fs.writeFileSync(
			lazyPath,
			fs.readFileSync(lazyPath, "utf8").replace("lazy chunk", "updated chunk")
		);

		await vi.waitFor(
			async () => {
				expect(await (await fetch(dynamicImportUrl)).text()).toBe(
					"updated chunk"
				);
			},
			{ timeout: 10_000, interval: 100 }
		);
	});

	test("emits only the additional modules that the Worker imports after a rebuild", async ({
		expect,
	}) => {
		const root = copyFixture("worker");
		const lazyPath = path.join(root, "src", "lazy.ts");
		const indexPath = path.join(root, "src", "index.ts");
		fs.writeFileSync(path.join(root, "src", "message.txt"), "text module");
		fs.writeFileSync(
			lazyPath,
			'import text from "./message.txt";\nexport const message = text;\n'
		);
		let assets: string[] = [];
		const recordWorkerAssets: RsbuildPlugin = {
			name: "record-worker-assets",
			setup(api) {
				api.onAfterEnvironmentCompile(({ stats, environment }) => {
					if (environment.name === "cloudflare") {
						assets = Object.keys(stats?.compilation.assets ?? {});
					}
				});
			},
		};
		const url = await startDevServer(root, { plugins: [recordWorkerAssets] });
		const dynamicImportUrl = new URL("/dynamic-import", url);
		const waitForOptions = { timeout: 10_000, interval: 100 };

		expect(await (await fetch(dynamicImportUrl)).text()).toBe("text module");
		expect(assets.filter((asset) => asset.endsWith(".txt"))).toHaveLength(1);

		// A rebuild that doesn't involve the importer keeps the module.
		assets = [];
		fs.appendFileSync(indexPath, "\n// Changed\n");
		await vi.waitFor(() => {
			expect(assets).not.toEqual([]);
		}, waitForOptions);
		expect(assets.filter((asset) => asset.endsWith(".txt"))).toHaveLength(1);
		expect(await (await fetch(dynamicImportUrl)).text()).toBe("text module");

		fs.writeFileSync(lazyPath, 'export const message = "lazy chunk";\n');
		await vi.waitFor(async () => {
			expect(await (await fetch(dynamicImportUrl)).text()).toBe("lazy chunk");
		}, waitForOptions);
		expect(assets.filter((asset) => asset.endsWith(".txt"))).toEqual([]);
	});

	test("forwards WebSockets once a broken Worker is fixed", async ({
		expect,
	}) => {
		const root = copyFixture("worker");
		const lazyPath = path.join(root, "src", "lazy.ts");
		const lazySource = fs.readFileSync(lazyPath, "utf8");
		fs.writeFileSync(lazyPath, `${lazySource}\nexport const broken = ;`);
		const url = await startDevServer(root);
		// Requests wait for Miniflare's first start, which fails.
		expect((await fetch(url)).status).toBe(500);

		fs.writeFileSync(lazyPath, lazySource);
		await vi.waitFor(
			async () => {
				expect((await fetch(url)).status).toBe(200);
			},
			{ timeout: 10_000, interval: 100 }
		);

		const webSocket = new WebSocket(
			new URL("/websocket", url.replace(/^http/, "ws")).href
		);
		onTestFinished(() => webSocket.close());
		await new Promise((resolve, reject) => {
			webSocket.addEventListener("open", resolve);
			webSocket.addEventListener("error", reject);
		});
		const message = new Promise((resolve) =>
			webSocket.addEventListener("message", ({ data }) => resolve(data))
		);
		webSocket.send("ping");
		expect(await message).toBe("ping");
	});

	test.for(["dev", "preview"] as const)(
		"sends the Worker's rejection of a WebSocket upgrade in %s",
		async (command, { expect }) => {
			const root = copyFixture("worker");
			let url: string;
			if (command === "dev") {
				url = await startDevServer(root);
				// WebSockets are forwarded once Miniflare first starts.
				await fetch(url);
			} else {
				unsetNodeEnv();
				await build(root);
				url = await startPreviewServer(root);
			}

			const { hostname, port } = new URL(url);
			const socket = net.connect(Number(port), hostname);
			onTestFinished(() => {
				socket.destroy();
			});
			await once(socket, "connect");
			socket.write(
				"GET /websocket-denied HTTP/1.1\r\n" +
					`Host: ${hostname}:${port}\r\n` +
					"Upgrade: websocket\r\n" +
					"Connection: Upgrade\r\n" +
					"Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\n" +
					"Sec-WebSocket-Version: 13\r\n\r\n"
			);

			const [head, body] = (await text(socket)).split("\r\n\r\n", 2);
			expect(head).toMatch(/^HTTP\/1\.1 401 /);
			expect(body).toBe("denied");
		}
	);

	test("fails to build a Worker that imports an unknown `cloudflare:` module", async ({
		expect,
	}) => {
		const root = copyFixture("worker");
		fs.writeFileSync(
			path.join(root, "src", "lazy.ts"),
			'export { message } from "cloudflare:unknown";\n'
		);

		await expect(build(root)).rejects.toThrow();
	});

	test("doesn't build the Worker's entrypoint without its extension as a client", async ({
		expect,
	}) => {
		const root = copyFixture("worker");
		setEntrypoint(root, "./src/index");
		fs.writeFileSync(path.join(root, "index.html"), "<!doctype html>\n");

		await build(root);

		const workerDir = path.join(root, ".cloudflare/output/v1/workers/default");
		expect(fs.existsSync(path.join(workerDir, "assets"))).toBe(false);
		expect(
			fs.readFileSync(path.join(workerDir, "bundle", "index.js"), "utf8")
		).toContain("from rsbuild + workerd");
	});

	test("writes the Build Output Specification", async ({ expect }) => {
		const root = copyFixture("worker");
		const outputDir = path.join(root, ".cloudflare", "output", "v1");
		const workerDir = path.join(outputDir, "workers", "default");
		// Rsbuild copies `public/` into the Worker's output directory too.
		fs.mkdirSync(path.join(root, "public"));
		fs.writeFileSync(path.join(root, "public", "script.js"), "console.log();");
		// Output from a previous build.
		fs.mkdirSync(path.join(outputDir, "workers", "stale"), { recursive: true });
		fs.writeFileSync(
			path.join(outputDir, "workers", "stale", "worker.config.json"),
			"{}"
		);

		// The Worker's entrypoint is Rsbuild's default entry, but not a client's,
		// even with an `index.html`.
		fs.writeFileSync(path.join(root, "index.html"), "<!doctype html>\n");

		await build(root);

		expect(fs.readdirSync(path.join(workerDir, "assets"))).toEqual([
			"script.js",
		]);
		const { rootConfig, workers } = await readBuildOutput(root);
		expect(rootConfig).toEqual({
			producer: {
				name: "rsbuild-plugin-cloudflare",
				version: expect.any(String),
			},
			buildContext: { isPreview: false, mode: "production" },
		});
		expect(Object.keys(workers)).toEqual(["default"]);
		expect(workers.default?.config).toMatchObject({
			name: "rsbuild-worker",
			compatibilityFlags: ["nodejs_compat"],
			manifest: {
				mainModule: "index.js",
				modules: { "index.js": { type: "esm" } },
			},
		});
		expect(
			Object.keys(workers.default?.config.manifest?.modules ?? {})
		).toHaveLength(1);
		expect(
			fs.readFileSync(path.join(workerDir, "bundle", "index.js"), "utf8")
		).toContain("from rsbuild + workerd");
	});

	// The Vite plugin rejects `vite build --watch`, as Vite's watch builds can't
	// keep the Build Output in sync.
	test("keeps the Build Output in sync in watch builds", async ({ expect }) => {
		const root = copyFixture("worker");
		const lazyPath = path.join(root, "src", "lazy.ts");
		const bundlePath = path.join(
			root,
			".cloudflare",
			"output",
			"v1",
			"workers",
			"default",
			"bundle",
			"index.js"
		);
		const waitForOptions = { timeout: 10_000, interval: 100 };

		await watchBuild(root);

		await vi.waitFor(async () => {
			const { workers } = await readBuildOutput(root);
			expect(workers.default?.config.name).toBe("rsbuild-worker");
		}, waitForOptions);
		expect(fs.readFileSync(bundlePath, "utf8")).toContain("lazy chunk");

		fs.writeFileSync(
			lazyPath,
			fs.readFileSync(lazyPath, "utf8").replace("lazy chunk", "updated chunk")
		);

		await vi.waitFor(() => {
			expect(fs.readFileSync(bundlePath, "utf8")).toContain("updated chunk");
		}, waitForOptions);
		const { workers } = await readBuildOutput(root);
		expect(workers.default?.config.manifest).toMatchObject({
			mainModule: "index.js",
		});
	});

	test.for([
		{ observability: "enabled: true" },
		{ observability: "logs: { enabled: true }" },
	])(
		"emits source maps by default when the Worker has `observability: { $observability }`",
		async ({ observability }, { expect }) => {
			const root = copyFixture("worker");
			enableObservability(root, observability);

			await build(root);

			const { workers } = await readBuildOutput(root);
			expect(workers.default?.config.manifest?.modules).toEqual({
				"index.js": { type: "esm" },
				"index.js.map": { type: "sourcemap" },
			});
		}
	);

	test("emits source maps with the top-level `output.sourceMap: true`", async ({
		expect,
	}) => {
		const root = copyFixture("worker");

		await build(root, { output: { sourceMap: true } });

		const { workers } = await readBuildOutput(root);
		expect(
			Object.keys(workers.default?.config.manifest?.modules ?? {})
		).toEqual(["index.js", "index.js.map"]);
	});

	test.for([false, { js: false }] as const)(
		"doesn't emit source maps with the top-level `output.sourceMap: %o`",
		async (sourceMap, { expect }) => {
			const root = copyFixture("worker");
			enableObservability(root, "enabled: true");

			await build(root, { output: { sourceMap } });

			const { workers } = await readBuildOutput(root);
			expect(
				Object.keys(workers.default?.config.manifest?.modules ?? {})
			).toEqual(["index.js"]);
		}
	);

	test("writes the Worker to the Build Output whatever its output directory", async ({
		expect,
	}) => {
		const root = copyFixture("worker");

		await build(root, {
			environments: {
				cloudflare: { output: { distPath: { root: "custom-worker-output" } } },
			},
		});

		expect(
			fs.existsSync(
				path.join(root, ".cloudflare/output/v1/workers/default/bundle/index.js")
			)
		).toBe(true);
		expect(fs.existsSync(path.join(root, "custom-worker-output"))).toBe(false);
	});

	test("previews the Build Output in workerd", async ({ expect }) => {
		unsetNodeEnv();
		const root = copyFixture("worker");
		await build(root);
		const url = await startPreviewServer(root);

		async function get(pathname: string): Promise<string> {
			return (await fetch(new URL(pathname, url))).text();
		}

		expect(await get("/")).toBe("Hello from rsbuild + workerd");
		expect(await get("/kv")).toBe("value");
		expect(await get("/node")).toBe("hello");
		expect(await get("/node-env")).toBe("production");
		expect(await get("/ssr")).toBe("true");
		expect(await get("/mode-condition")).toBe("production");
		expect(await get("/extensions")).toBe(".mts .cjs");
		expect(await get("/dynamic-import")).toBe("lazy chunk");
		expect(await get("/secret")).toBe("from-dev-vars");
	});

	test("runs the Worker when a framework serves it in Node.js", async ({
		expect,
	}) => {
		const root = copyFixture("worker");
		// Like TanStack Start, which builds its server environment for Node.js and
		// serves the server bundle with `server.setup`: in dev, it handles some
		// requests before the Cloudflare plugin, with the bundle that
		// `loadBundle()` returns.
		const nodeServerPlugin: RsbuildPlugin = {
			name: "node-server",
			setup(api) {
				api.modifyRsbuildConfig((config, { mergeRsbuildConfig }) =>
					mergeRsbuildConfig(config, {
						environments: {
							cloudflare: { output: { target: "node", module: false } },
						},
						server: {
							setup: (context) => {
								if (context.action === "preview") {
									context.server.middlewares.use((_req, res) => {
										res.end("Hello from Node.js");
									});
									return;
								}
								const { environments } = context.server;
								context.server.middlewares.use(async (req, res, next) => {
									if (req.method !== "POST") {
										return next();
									}
									const bundle = await environments.cloudflare?.loadBundle<{
										default: { fetch: (request: Request) => Promise<Response> };
									}>("index");
									const response = await bundle?.default.fetch(
										new Request(new URL(req.url ?? "/", "http://localhost"), {
											method: "POST",
										})
									);
									res.end(`Framework: ${await response?.text()}`);
								});
							},
						},
					})
				);
			},
		};
		const devUrl = await startDevServer(root, { plugins: [nodeServerPlugin] });
		expect(await (await fetch(devUrl)).text()).toBe(
			"Hello from rsbuild + workerd"
		);
		expect(
			await (await fetch(new URL("/kv", devUrl), { method: "POST" })).text()
		).toBe("Framework: value");

		await build(root, { plugins: [nodeServerPlugin] });
		const previewUrl = await startPreviewServer(root, {
			plugins: [nodeServerPlugin],
		});
		expect(await (await fetch(previewUrl)).text()).toBe(
			"Hello from rsbuild + workerd"
		);
	});

	test("gives Workers the preview server's URL when Rsbuild picks the port", async ({
		expect,
	}) => {
		const root = copyFixture("worker");
		await build(root);
		const url = await startPreviewServer(root, { server: { port: 0 } });

		const preview = await (await fetch(new URL("/stream", url))).text();
		expect(new URL(preview).port).toBe(new URL(url).port);
	});
});
