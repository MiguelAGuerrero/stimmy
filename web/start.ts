// What the page opens: the scene its address names (?scene=lotus), a session of
// several (?session, session.ts), or, where it names neither, the launcher (ui/launcher.ts). The app's own address and its
// icon on a home screen name none; a reload stays in the scene it is on.
// Each is loaded only when it is what opens: main.ts runs its scene as it loads.

import { startEarly } from "./audio/early.ts";
import { opened } from "./opening.ts";
import { sessionHost } from "./session-host.ts";
import { askedScene, openHere, SCENES } from "./scenes/index.ts";
import { sounds } from "./scenes/heard.ts";

/** Whether the page shows a session (session.ts), the launcher or the scene: the rest is hidden by its styles (index.html). */
const at = askedScene() !== undefined ? "scene" : new URLSearchParams(location.search).has("session") ? "session" : "launcher";
document.documentElement.dataset.at = at;

try {
  if (at === "scene") await import("./main.ts");
  else if (at === "session") {
    (await import("./session.ts")).openSession(document.querySelector<HTMLElement>("#session")!);
    document.documentElement.dataset.started = "";
  }
  else {
    const close = (await import("./ui/launcher.ts")).openLauncher(document.querySelector<HTMLElement>("#launcher")!);
    const launching = new AbortController();
    // Gone back to by the browser, which kept the page as it was left: the scenes may have changed since.
    window.addEventListener("pageshow", (event) => {
      if (event.persisted) location.reload();
    }, { signal: launching.signal });
    // The first scene opened to play runs in this page: the touch on its card
    // starts its sound, which another page would have to wait for a touch of its own to do.
    openHere((name, url) => {
      if (sounds(SCENES[name]?.scene)) startEarly();
      return () => {
        launching.abort();
        window.history.pushState(null, "", url);
        close();
        document.documentElement.dataset.at = "scene";
        // Until it has started, an error says that it could not.
        delete document.documentElement.dataset.started;
        // Gone back from before the scene can answer that (behind.ts).
        const loading = new AbortController();
        window.addEventListener("popstate", () => location.reload(), { signal: loading.signal });
        import("./main.ts").then(opened, reportError).finally(() => loading.abort());
      };
    });
    document.documentElement.dataset.started = "";
  }
  opened();
} catch (error) {
  // As an error of the page's own, so the panel that says it could not start shows (index.html).
  reportError(error);
}

// Offline and installable: the service worker (public/sw.js) stores the page
// and its files. Only in the built site: in development it would serve stale
// files.
if (import.meta.env.PROD && sessionHost() === undefined && "serviceWorker" in navigator) {
  // A newer worker is asked for on every opening: left to itself, a browser may put it off, and the old one's faults go on.
  navigator.serviceWorker.register("./sw.js").then((worker) => (navigator.onLine ? worker.update() : undefined)).catch((error) => console.warn("no offline support:", error));
}
