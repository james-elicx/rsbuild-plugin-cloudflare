import * as fs from "node:fs";
import * as path from "node:path";
import { removeDirSync } from "@cloudflare/workers-utils";
import { createRsbuild } from "@rsbuild/core";
import getPort from "get-port";
// The built plugin, which reads the internal Workers bundled alongside it.
import { cloudflare } from "rsbuild-plugin-cloudflare";
import { onTestFinished, vi } from "vitest";
import type { RsbuildConfig } from "@rsbuild/core";
import type { PluginConfig } from "rsbuild-plugin-cloudflare";

/**
 * Copies a fixture so that tests can modify its files. The copy stays inside
 * this package so that the fixture's imports (such as `cf/config`) resolve.
 *
 * @param name The fixture directory name.
 * @returns The path of the copy, which is removed when the test finishes.
 */
export function copyFixture(name: string): string {
	const tmpRoot = path.join(import.meta.dirname, "..", "..", ".tmp");
	fs.mkdirSync(tmpRoot, { recursive: true });
	const root = fs.mkdtempSync(path.join(tmpRoot, `${name}-`));
	fs.cpSync(path.join(import.meta.dirname, "fixtures", name), root, {
		recursive: true,
		filter: (source) => !/[/\\](\.cloudflare|dist)$/.test(source),
	});
	onTestFinished(() => removeDirSync(root));
	return root;
}

/**
 * Lets Rsbuild set `NODE_ENV` for its command, as when it runs from its CLI,
 * rather than Vitest's `test`. Otherwise, Rsbuild builds with Rspack's `none`
 * mode, which disables the cache that makes dev rebuilds incremental.
 */
export function unsetNodeEnv(): void {
	vi.stubEnv("NODE_ENV", undefined);
	onTestFinished(() => {
		vi.unstubAllEnvs();
	});
}

function createFixtureRsbuild(
	root: string,
	config: RsbuildConfig,
	pluginConfig: PluginConfig = {}
) {
	return createRsbuild({
		cwd: root,
		config: {
			...config,
			plugins: [
				cloudflare({
					persistState: false,
					inspectorPort: false,
					types: { generate: false },
					...pluginConfig,
				}),
				...(config.plugins ?? []),
			],
			logLevel: "warn",
		},
	});
}

/**
 * Starts an Rsbuild dev server for a fixture copy with the Cloudflare plugin,
 * in development mode, as `rsbuild dev` does.
 *
 * @param root The fixture root.
 * @param config Additional Rsbuild config from the fixture's `rsbuild.config.ts`.
 * @param pluginConfig Additional options for the Cloudflare plugin.
 * @returns The dev server's URL, closed when the test finishes.
 */
export async function startDevServer(
	root: string,
	config: RsbuildConfig = {},
	pluginConfig: PluginConfig = {}
): Promise<string> {
	unsetNodeEnv();
	const rsbuild = await createFixtureRsbuild(
		root,
		{
			...config,
			server: { port: await getPort(), strictPort: true, ...config.server },
		},
		pluginConfig
	);
	const { server, urls } = await rsbuild.startDevServer();
	onTestFinished(() => server.close());
	const [url] = urls;
	if (url === undefined) {
		throw new Error("The dev server didn't report a URL.");
	}
	return url;
}

/**
 * Runs a production build for a fixture copy with the Cloudflare plugin.
 *
 * @param root The fixture root.
 * @param config Additional Rsbuild config from the fixture's `rsbuild.config.ts`.
 * @param pluginConfig Additional options for the Cloudflare plugin.
 */
export async function build(
	root: string,
	config: RsbuildConfig = {},
	pluginConfig: PluginConfig = {}
): Promise<void> {
	const rsbuild = await createFixtureRsbuild(root, config, pluginConfig);
	const { close } = await rsbuild.build();
	await close();
}

/**
 * Starts a watch build for a fixture copy with the Cloudflare plugin, as
 * `rsbuild build --watch` does. It returns once watching has started, before
 * the first build finishes.
 *
 * @param root The fixture root.
 * @param config Additional Rsbuild config from the fixture's `rsbuild.config.ts`.
 * @param pluginConfig Additional options for the Cloudflare plugin.
 */
export async function watchBuild(
	root: string,
	config: RsbuildConfig = {},
	pluginConfig: PluginConfig = {}
): Promise<void> {
	const rsbuild = await createFixtureRsbuild(root, config, pluginConfig);
	const { close } = await rsbuild.build({ watch: true });
	onTestFinished(close);
}

/**
 * Starts an Rsbuild preview server for a fixture copy that has been built.
 *
 * @param root The fixture root.
 * @param config Additional Rsbuild config from the fixture's `rsbuild.config.ts`.
 * @returns The preview server's URL, closed when the test finishes.
 */
export async function startPreviewServer(
	root: string,
	config: RsbuildConfig = {}
): Promise<string> {
	const rsbuild = await createFixtureRsbuild(root, {
		...config,
		server: { port: await getPort(), strictPort: true, ...config.server },
	});
	const { server, urls } = await rsbuild.preview();
	onTestFinished(() => server.close());
	const [url] = urls;
	if (url === undefined) {
		throw new Error("The preview server didn't report a URL.");
	}
	return url;
}
