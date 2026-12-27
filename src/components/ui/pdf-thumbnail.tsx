import { useEffect, useRef } from "react";
import type { PDFDocumentLoadingTask, RenderTask } from "pdfjs-dist";

// Only one thumbnail is decoded at a time. The full viewer remains independent.
let pending = Promise.resolve();
export function PdfThumbnail({url,bytes}:{url:string;bytes:number|null}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const node = canvas.current;
    if (!node || !url || (bytes && bytes > 20 * 1024 * 1024)) return;
    let cancelled = false;
    let task:PDFDocumentLoadingTask | undefined;
    let rendering:RenderTask | undefined;
    async function draw() {
      if (!node || cancelled || !node.isConnected) return;
      try {
        const pdf = await import("pdfjs-dist");
        if(cancelled) return;
        pdf.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs",import.meta.url).toString();
        task = pdf.getDocument({url,withCredentials:true,disableAutoFetch:true,disableStream:true});
        const doc = await task.promise;
        if(cancelled) return;
        const page = await doc.getPage(1);
        if(cancelled) return;
        const size = page.getViewport({scale:1});
        const viewport = page.getViewport({scale:Math.min(260/size.width,340/size.height)});
        node.width=Math.ceil(viewport.width);
        node.height=Math.ceil(viewport.height);
        rendering = page.render({canvas:node,viewport});
        await rendering.promise;
        if(!cancelled) node.hidden=false;
      } finally {
        const current=task;
        task=undefined;
        rendering=undefined;
        await current?.destroy();
      }
    }
    const observer=new IntersectionObserver(([entry])=>{
      if(!entry.isIntersecting) return;
      observer.disconnect();
      pending=pending.then(draw).catch(()=>{ /* Locked or unavailable files keep the PDF illustration. */ });
    },{rootMargin:"140px"});
    observer.observe(node.parentElement!);
    return ()=>{
      cancelled=true;
      observer.disconnect();
      rendering?.cancel();
      void task?.destroy().catch(()=>{});
      task=undefined;
      node.hidden=true;
      node.width=node.height=0;
    };
  },[url,bytes]);
  return <span className="pdf-preview" aria-hidden>
    <svg viewBox="0 0 100 112" preserveAspectRatio="xMidYMid slice">
      <path fill="currentColor" opacity=".1" d="M0 0h100v112H0z"/>
      <path fill="currentColor" opacity=".14" d="M0 60Q50 92 100 20v92H0Z"/>
      <path fill="white" d="M24 17h37l16 16v61H24z"/>
      <path fill="#f1c7c5" d="M61 17v16h16z"/>
      <path stroke="#d7dbe4" strokeWidth="3" d="M32 42h36M32 51h31M32 80h29"/>
      <rect fill="#c33840" x="15" y="56" width="50" height="20" rx="5"/>
      <text x="40" y="71" fontSize="14" fontWeight="700" textAnchor="middle" fill="white">PDF</text>
    </svg>
    <canvas hidden ref={canvas}/>
  </span>;
}
