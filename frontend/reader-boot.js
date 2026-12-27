// Inlined in the head by Vite. Start the local read before parsing the app bundle.
// Independent of the entry module, which may itself have failed to load.
window.setTimeout(() => {
  const launch = document.getElementById("launch");
  const worker = navigator.serviceWorker?.controller;
  if (
    !launch ||
    !worker ||
    document.querySelector("#root input, #root form, #root [role=dialog]")
  )
    return;
  const rollback = document.createElement("button");
  rollback.textContent = "เปิดเวอร์ชันก่อนหน้า";
  rollback.style.cssText =
    "padding:12px 16px;border:0;border-radius:14px;color:white;background:#b84410";
  rollback.onclick = () => {
    const channel = new MessageChannel();
    channel.port1.onmessage = (event) => {
      if (event.data) location.reload();
      else rollback.textContent = "ไม่มีเวอร์ชันสำรองในเครื่อง";
    };
    worker.postMessage("RECOVER_SHELL", [channel.port2]);
  };
  launch.append(rollback);
}, 12000);
window.readerBoot = new Promise((resolve, reject) => {
  const open = indexedDB.open("routerao-reader", 2);
  open.onupgradeneeded = () => {
    for (const name of ["reads", "outbox"])
      if (!open.result.objectStoreNames.contains(name))
        open.result.createObjectStore(name);
  };
  open.onerror = () => reject(open.error);
  open.onsuccess = () => {
    const db = open.result;
    const tx = db.transaction(["reads", "outbox"]);
    const session = tx.objectStore("reads").get("session");
    let queue, dashboard, endpoint;
    session.onsuccess = () => {
      if (!session.result) return;
      const account = JSON.parse(session.result.body);
      if (!account?.id) return;
      queue = tx.objectStore("outbox").get(account.id);
      let path = location.pathname;
      if (path === "/" && location.search === "?launch=1") {
        try {
          const resume = localStorage.getItem(
            "bn-trip-offline-screen-" + account.id,
          );
          if (resume) path = resume.split("?")[0];
        } catch {
          /* session storage may be disabled */
        }
      }
      const page = {
        "/": "dashboard",
        "/settings": "settings",
        "/analytics": "analytics",
        "/trip-ideas": "ideas",
        "/badges": "badges",
      }[path];
      if (page) {
        endpoint = "/api/reader?page=" + page;
        dashboard = tx.objectStore("reads").get(account.id + ":" + endpoint);
      }
    };
    tx.oncomplete = () =>
      resolve({
        db,
        session: session.result,
        queue: queue?.result,
        endpoint,
        dashboard: dashboard?.result,
      });
    tx.onabort = () => resolve({ db });
  };
});
window.readerBoot.catch(() => {});
