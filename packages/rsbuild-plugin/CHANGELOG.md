# rsbuild-plugin-cloudflare

## 0.0.14

### Patch Changes

- Document that `rsbuild build --watch` keeps the Build Output in sync, where the Vite plugin now rejects `vite build --watch`
- Start the Worker in dev once it's fixed after workerd failed to start it, e.g. while a Durable Object declared in the config has no class yet
- Dispose of the remote bindings' proxy sessions when the dev or preview server closes, as the Vite plugin now does

### Upstream Changes (`@cloudflare/vite-plugin`)

- Don't restart the dev server when a file imported with ?raw or ?url changes (cloudflare/workers-sdk#17718)
- Don't restart Miniflare at startup when the Worker exports a helper function (cloudflare/workers-sdk#17694)
- Fix `experimental.bundledDev` page loads on Vite 8.4.4 (cloudflare/workers-sdk#17778)
- Show a clear error for `vite build --watch` (cloudflare/workers-sdk#17613)
- Replace C3 with a migration notice (cloudflare/workers-sdk#17504)
- Fix `vite dev` when the Worker and `cloudflare.config.ts` import the same module (cloudflare/workers-sdk#17779)
- Fix `vite dev` breaking when a Durable Object or Workflow is added to the config (cloudflare/workers-sdk#17823)
- Fix `vite build` never exiting after prerendering with remote bindings (cloudflare/workers-sdk#17824)

## 0.0.13

### Upstream Changes (`@cloudflare/vite-plugin`)

- CC-9274: add support for container image jurisdictions (cloudflare/workers-sdk#16843)

## 0.0.12

### Patch Changes

- Match HTML paths in the public directories case-sensitively in dev, as deployed assets do
- Support the Vite plugin's new `containers` option, which turns off local Containers in dev and preview

### Upstream Changes (`@cloudflare/vite-plugin`)

- Match deployed Workers HTML path casing in vite dev (cloudflare/workers-sdk#17256)
- fix(vite-plugin): only clean the Build Output directory when a build starts (cloudflare/workers-sdk#17400)
- Prepare stable releases of `cf` dependencies and Vite plugin v2 (cloudflare/workers-sdk#17463)
- ci: type check with tsrs (cloudflare/workers-sdk#17468)
- Fix `vite dev` failing to start when the default entrypoint is declared in `exports` (cloudflare/workers-sdk#17493)
- Forward Durable Object [onHibernate] lifecycle hook (cloudflare/workers-sdk#17498)
- fix: surface module errors with properties that can't be serialized (cloudflare/workers-sdk#17541)
- Fix `vite dev` with Vite 8 when a Worker dependency calls `require()` on an excluded package (cloudflare/workers-sdk#17617)
- Deliver import.meta.hot.send() messages from requests with an empty response body (cloudflare/workers-sdk#17612)
- Add a `containers` option to turn off local Containers (cloudflare/workers-sdk#17254)
- Don't restart the dev server when the client's index.html changes (cloudflare/workers-sdk#17616)
- Forward request headers to the Worker as sent (cloudflare/workers-sdk#17194)
- Fix `vite dev` when a Worker dependency imports a package directory with no `index.js` (cloudflare/workers-sdk#17615)
- Fix the `cf migrate` command suggested for Wrangler configuration files (cloudflare/workers-sdk#17629)

## 0.0.11

### Upstream Changes (`@cloudflare/vite-plugin`)

- Prefer `CLOUDFLARE_COMPLIANCE_REGION` to the configured `complianceRegion` (cloudflare/workers-sdk#17291)
- Restore Date and bigint values on forwarded tail events (cloudflare/workers-sdk#15181)
- Throw a formatted `ConfigValidationError` from `loadAndParseConfig` and `loadAndParseConfigSettings` (cloudflare/workers-sdk#17343)
- Add `appendRuntimeTypes()` for adding runtime types to a generated `.d.ts` file (cloudflare/workers-sdk#17341)

## 0.0.10

### Patch Changes

- Include Worker source maps in builds by default only when the Worker enables observability, as the Vite plugin now does

### Upstream Changes (`@cloudflare/vite-plugin`)

- Match production when \_headers paths repeat (cloudflare/workers-sdk#17242)
- Forward non-101 WebSocket upgrade responses (cloudflare/workers-sdk#17213)
- Include Worker source maps by default only when observability is enabled (cloudflare/workers-sdk#17319)

## 0.0.9

### Upstream Changes (`@cloudflare/vite-plugin`)

- Add local development support for /cdn-cgi/image/ URL transformations [Part 3] (cloudflare/workers-sdk#16678)

## 0.0.8

### Upstream Changes (`@cloudflare/vite-plugin`)

- Use Build Output's mode, or none, for preview's local env (cloudflare/workers-sdk#17166)
- Prefer `CLOUDFLARE_ACCOUNT_ID` to the configured `accountId` (cloudflare/workers-sdk#17205)

## 0.0.7

### Patch Changes

- Build with tsdown 0.22, as the Vite plugin does, still shipping its internal Workers and declarations that only import the plugin's dependencies
- Trust Rsbuild's `server.allowedHosts` for the `/cdn-cgi/` endpoints with `X_LOCAL_EXPLORER_USE_VITE_ALLOWED_HOSTS=true`, as the Vite plugin trusts Vite's
- Avoid loading Miniflare during builds, as the Vite plugin does
- Update Miniflare and the workers-sdk packages to the versions that the Vite plugin uses
- Disable the Worker environments' chunk splitting with `splitChunks`, as Rsbuild deprecated `performance.chunkSplit`

### Upstream Changes (`@cloudflare/vite-plugin`)

- Migrate all remaining tsup builds to tsdown (cloudflare/workers-sdk#14578)
- Support localhost subdomains and opt-in Local Explorer hosts (cloudflare/workers-sdk#17034)
- Remove wrangler dependency (cloudflare/workers-sdk#16174)
- Keep deferred imports alive after request completion (cloudflare/workers-sdk#16385)
- Skip the Docker image lookup when a project has no Containers (cloudflare/workers-sdk#17030)
- Lazy-load Miniflare for bundle-only builds (cloudflare/workers-sdk#17076)

## 0.0.6

### Patch Changes

- Make `WorkerConfig` the parsed Worker configuration that auxiliary and prerender Worker `config` accepts
- Write Build Output v1 to `.cloudflare/output/v1/` and record the plugin as its producer
- Track the Vite plugin's dev and preview plugins after Container image preparation moved to `@cloudflare/containers-shared`

### Upstream Changes (`@cloudflare/vite-plugin`)

- Remove `CLOUDFLARE_CF_AUTH` and require explicit auth for remote bindings sessions (cloudflare/workers-sdk#16838)
- Use the local Artifacts simulator when remote is omitted (cloudflare/workers-sdk#16735)
- Move `@cloudflare/config` package to 1.0 RC (cloudflare/workers-sdk#16907)
- `@cloudflare/build-output-utils` v1 RC (cloudflare/workers-sdk#16917)
- Vite plugin v2 RC (cloudflare/workers-sdk#16921)
- Remove the cf-vite delegate (cloudflare/workers-sdk#16759)
- Share getWorkerZone and toApiComplianceRegion with the Vite and Vitest plugins (cloudflare/workers-sdk#16880)
- Share cf config Container image preparation with the Vite plugin (cloudflare/workers-sdk#16877)

## 0.0.5

### Patch Changes

- Update the copied and mirrored declarations' hashes for upstream's Container cleanup move
- Copy the assets that the prerender Worker imports to the client's build output, as the Vite plugin does

### Upstream Changes (`@cloudflare/vite-plugin`)

- Delegate Container cleanup to Miniflare (cloudflare/workers-sdk#16413)
- Support Container tests with cloudflare.config.ts (cloudflare/workers-sdk#16682)
- Remove `builder.buildApp` and consolidate logic in `buildApp` hook (cloudflare/workers-sdk#16761)
- Always name `cf` in actionable messages (cloudflare/workers-sdk#16830)

## 0.0.4

### Patch Changes

- Document that Workers' CSS is compiled for Rsbuild's browserslist (#57)
- Export the `CloudflareConfig` and `WorkerConfig` types, as the Vite plugin does (#58)

### Upstream Changes (`@cloudflare/vite-plugin`)

- Support cloudflare.config.ts with the new config option (cloudflare/workers-sdk#16424)
- Move shared tooling helpers to workers-utils (cloudflare/workers-sdk#16623)
- Export CloudflareConfig and deprecate the old type name (cloudflare/workers-sdk#16656)
- fix: respect user build.cssTarget in Worker environments (cloudflare/workers-sdk#16698)
- Enable local Artifacts in development tools [3/3] (cloudflare/workers-sdk#16186)
- Support CLOUDFLARE_AUTH_PROFILE (cloudflare/workers-sdk#16599)
- Preserve request origin for incoming paths (cloudflare/workers-sdk#16608)
- Set the Build Output directories in configEnvironment (cloudflare/workers-sdk#16736)
- Stop persisting account selections made by `cf` (cloudflare/workers-sdk#16683)

## 0.0.3

### Patch Changes

- Keep remote bindings' proxy sessions running when the dev server restarts, as the Vite plugin does
- Keep remote bindings' proxy sessions running across dev server restarts with workers-sdk's auth keys
- Fix Workers failing to start after a dev rebuild when an unchanged module imports a `.wasm`, `.txt` or other additional module (#54)

### Upstream Changes (`@cloudflare/vite-plugin`)

- Treat cloudflare:durable-objects as a built-in module (cloudflare/workers-sdk#16452)
- Preserve Worker response statusText in dev and preview (cloudflare/workers-sdk#16453)
- Preserve repeated Set-Cookie request headers (cloudflare/workers-sdk#16486)
- Simplify WebSocket header forwarding (cloudflare/workers-sdk#16488)
- Clear Worker export types when the dev server closes (cloudflare/workers-sdk#16457)
- Use cf credentials for remote bindings (cloudflare/workers-sdk#16428)
- fix(vite-plugin): don't destroy WebSockets owned by other upgrade listeners (cloudflare/workers-sdk#15659)
- Route DevTools WebSocket upgrades explicitly (cloudflare/workers-sdk#16519)
- Close disabled HMR WebSocket upgrades (cloudflare/workers-sdk#15290)
- Support remote Analytics Engine bindings in local dev (cloudflare/workers-sdk#16536)
- Revert "Version Packages" (cloudflare/workers-sdk#16554)
- Customize the full parsed configuration (cloudflare/workers-sdk#16573)
- Accept cloudflare.config.ts bindings and share local env resolution (cloudflare/workers-sdk#16514)

## 0.0.2

### Patch Changes

- Require `@rsbuild/core` 2.2.10 or later, which builds Workers as ES modules (#38)
- Support React Server Components (#40)
- Document React Server Components and custom server entries with TanStack Start (#44)

## 0.0.1

### Patch Changes

- Print Worker-only dev server URLs once it listens
- Import upstream code directly and export helpers instead of copying them
- Rename the package to rsbuild-plugin-cloudflare and export cloudflare()
- Publish releases to npm with generated changesets
- Support frameworks that configure their server environment for Node.js, such as TanStack Start
- Run Workers in workerd when frameworks load them with loadBundle() in dev, so TanStack Start no longer needs its dev middleware turned off
- Rename the viteEnvironment option to rsbuildEnvironment
- Apply the config in a Worker's Rsbuild environment once, rather than running its functions and appending its arrays twice
- Fix assets that the Worker imports sometimes missing from the build
- Give assets that the Worker imports the same names as the client's, so pages no longer link a stylesheet twice in production
- Give Workers the preview server's actual URL when Rsbuild picks another port
- Forward WebSockets to the Worker in dev once it starts, even if its first start failed
- Always write Workers to their Build Output location, even when their environment sets output.distPath
- Warn that Containers aren't supported in builds and previews, as in dev
- Don't read \_headers and \_redirects from public/ when server.publicDir is false
- Reject a Worker environment named "web", which is Rsbuild's client environment
- Warn when a Worker's environment sets output.externals, which workerd can't import
- Replace process.env with an empty object in Workers without nodejs_compat
- Set import.meta.env.SSR to true in Workers
- Resolve the development or production export condition in Workers
- Resolve the same file extensions in Workers as the Vite plugin
- Skip the /\_\_debug page in VS Code JavaScript Debug terminals, and list no Workers on it for assets-only configs, like the Vite plugin
- Log how many imported assets were moved to the client build output, like the Vite plugin
- Resolve envDir with the Vite plugin's resolveEnvDir
- Document more differences from the Vite plugin
- Warn about Node.js imports in Workers without the `nodejs_compat` flag, instead of failing to resolve them
- Give Workers an empty default export when their entrypoint has none
- Stop emitting additional modules that a Worker no longer imports after a rebuild
- Fail the build when a Worker imports an unknown `cloudflare:` module, instead of at runtime
- Minify the CSS that Workers import as the client does, so that pages link one stylesheet whatever `output.minify` is
- Apply the top-level `output.sourceMap` setting to Workers
- Resolve Worker entrypoints with the environment's extensions and aliases, as the Vite plugin does
- Don't build a `devOnly` or `assetsOnly` Worker's Rsbuild environment as a client
- Fail the build when `assetsOnly` is set but no client is built, as the Vite plugin does
- Warn that Containers aren't supported once per dev server, rather than on every Worker reload
- Give Workers the server's URL from the start, rather than once the server listens
- Build and serve the client from Rsbuild's default entry (`src/index.*`) when `index.html` exists and the entry isn't a Worker's
- Document that the dev server also serves the Workers' build output
- Copy only the public assets, rather than building `src/index.*` as a client, when no client or Worker is built, as the Vite plugin does
- Fail an `assetsOnly` build when the public directory is empty, and don't fail it with a prerender Worker, as the Vite plugin does
- Don't build a Worker's entrypoint as the client when the Worker imports it without its extension
- Document that `rsbuild build` writes a Cloudflare Build Output that `cf deploy --prebuilt` can deploy (#26)
- Fix Workers failing to start in workerd when they import assets with `new URL(..., import.meta.url)`, as TanStack's devtools do
- Don't rebuild when Miniflare writes its state to `.cloudflare`, as the Vite plugin doesn't
- Document how to set up TanStack Start (#30)

### Upstream Changes (`@cloudflare/vite-plugin`)

- Record the Worker main module from the bundle (cloudflare/workers-sdk#16412)
