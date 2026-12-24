// The build (npm run build), so that the app opens with as little to wait for as it can.

import type { Plugin } from "vite";

/**
 * A session's files (session.ts) asked for as the page arrives, not once its
 * first script has run: only at the addresses that open one (start.ts).
 */
const sessionSooner = (): Plugin => ({
  name: "session-sooner",
  transformIndexHtml: {
    order: "post",
    handler(_html, { bundle }) {
      const chunks = Object.values(bundle ?? {}).filter((it) => it.type === "chunk");
      const session = chunks.find((it) => it.name === "session");
      if (session === undefined) return;
      const files = [session.fileName, ...session.imports];
      return [{
        tag: "script",
        injectTo: "head",
        children: `if (!/[?&](scene|studio)\\b/.test(location.search)) ${JSON.stringify(files)}.forEach(function (file) { var it = document.createElement("link"); it.rel = "modulepreload"; it.href = "./" + file; document.head.append(it); });`,
      }];
    },
  },
});

export default {
  plugins: [sessionSooner()],
  build: {
    rolldownOptions: {
      output: {
        // three in a file of its own: it stays the same from one version of the app to the next, so it is downloaded once.
        codeSplitting: { groups: [{ name: "three", test: /node_modules[\\/]three[\\/]/ }] },
      },
    },
  },
};
