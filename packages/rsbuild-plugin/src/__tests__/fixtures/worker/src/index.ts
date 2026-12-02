import { Buffer } from "node:buffer";
import { env } from "cloudflare:workers";
import cjs from "./extensions/common";
import { mts } from "./extensions/module";
import { modeCondition } from "#mode";

interface Env {
	KV: KVNamespace;
	GREETING: string;
	SECRET: string;
	STREAM: StreamBinding;
}

export default {
	async fetch(request, workerEnv) {
		const { origin, pathname } = new URL(request.url);

		switch (pathname) {
			case "/kv": {
				await workerEnv.KV.put("key", "value");
				return new Response(await workerEnv.KV.get("key"));
			}
			case "/node": {
				return new Response(Buffer.from("aGVsbG8=", "base64").toString());
			}
			case "/process": {
				return new Response(typeof process.env);
			}
			case "/node-env": {
				return new Response(process.env.NODE_ENV);
			}
			case "/ssr": {
				return new Response(String(import.meta.env.SSR));
			}
			case "/mode-condition": {
				return new Response(modeCondition);
			}
			case "/extensions": {
				return new Response(`${mts} ${cjs}`);
			}
			case "/dynamic-import": {
				const { message } = await import("./lazy");
				return new Response(message);
			}
			case "/secret": {
				return new Response(workerEnv.SECRET);
			}
			case "/websocket": {
				const { 0: client, 1: server } = new WebSocketPair();
				server.accept();
				server.addEventListener("message", ({ data }) => server.send(data));
				return new Response(null, { status: 101, webSocket: client });
			}
			case "/websocket-denied": {
				return new Response("denied", { status: 401 });
			}
			case "/stream": {
				// Stream builds the preview URL from the server's public URL.
				const video = await workerEnv.STREAM.upload(`${origin}/video`);
				return new Response(video.preview);
			}
			case "/video": {
				return new Response(new Uint8Array([0, 1, 2, 3]));
			}
		}

		return new Response(`${(env as Env).GREETING} from rsbuild + workerd`);
	},
} satisfies ExportedHandler<Env>;
