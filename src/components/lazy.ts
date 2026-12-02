/* Heavy components are split out of the main bundle. The scene before the one
   that shows them preloads them, so the recording never shows a loading state.

   React.lazy would not do: it starts loading on first render and suspends
   even when the module is already there, because a promise always resolves
   asynchronously, so the fallback still shows for a frame. A scene renders
   `loaded()` directly, and only when it is not there yet renders a component
   that suspends on `use(preload())`. */

export type Preloadable<M> = {
  preload: () => Promise<M>;
  loaded: () => M | undefined;
};

function preloadable<M>(load: () => Promise<M>): Preloadable<M> {
  let module: M | undefined;
  let pending: Promise<M> | undefined;
  return {
    preload: () =>
      (pending ??= load().then(
        (m) => (module = m),
        (e: unknown) => {
          pending = undefined; // the next call tries again
          throw e;
        },
      )),
    loaded: () => module,
  };
}

// Three.js and React Three Fiber, for scene 3. Preloaded by scene 2.
export const twinSceneModule = preloadable(() => import("./TwinScene"));

// Swagger UI, for the last step of scene 4. Preloaded when scene 4 opens.
export const apiDocsModule = preloadable(() => import("./ApiDocs"));
