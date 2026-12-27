import { createElement, useEffect, useState, type ComponentType } from "react";

export default function dynamic<P extends object>(
  load: () => Promise<ComponentType<P>>,
  options: { loading?: () => React.ReactNode } = {},
) {
  // Share the import across mounts. Show a cached page immediately and
  // commit a newly loaded tab without waiting for a Suspense reveal.
  let loaded: ComponentType<P> | undefined;
  let pending: Promise<ComponentType<P>> | undefined;
  function resolve() {
    return (pending ??= load().then(
      (component) => (loaded = component),
      (error) => {
        pending = undefined;
        throw error;
      },
    ));
  }
  return function Dynamic(props: P) {
    const [Page, setPage] = useState(() => loaded);
    const [failed, setFailed] = useState(false);
    useEffect(() => {
      if (Page || failed) return;
      let live = true;
      void resolve().then(
        (component) => {
          if (live) setPage(() => component);
        },
        () => {
          if (live) setFailed(true);
        },
      );
      return () => {
        live = false;
      };
    }, [Page, failed]);
    if (Page) return createElement(Page, props);
    if (failed)
      return (
        <button type="button" onClick={() => setFailed(false)}>
          โหลดอีกครั้ง
        </button>
      );
    return options.loading?.() ?? null;
  };
}
