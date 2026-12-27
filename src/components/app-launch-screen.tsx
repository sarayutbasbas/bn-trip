"use client";

import Image from "next/image";
import { useEffect, useState } from "react";

// Only cover the initial streamed fallback. Subsequent routes have their own skeletons.
export function AppLaunchScreen() {
  const [done, setDone] = useState(false);
  useEffect(() => {
    const scene = document.querySelector(".app-glass-scene-content");
    const observer = new MutationObserver(check);
    function check() {
      if (scene?.querySelector("[data-app-loading]")) return;
      observer.disconnect();
      setDone(true);
    }
    if (scene) observer.observe(scene, { childList: true, subtree: true });
    check();
    return () => observer.disconnect();
  }, []);
  if (done) return null;
  return <div className="app-launch-screen" role="status">
    <Image className="route-mark" src="/routerao-icon-192.png" width={76} height={76} alt="" priority unoptimized />
    <strong>RouteRao</strong>
    <span>กำลังเปิดแอป…</span>
    <a href="">โหลดใหม่</a>
  </div>;
}
