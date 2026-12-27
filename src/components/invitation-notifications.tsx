"use client";
import { Toast } from "./ui/toast";
import { AppButton } from "@/src/components/ui/buttons";
import { OnlineButton } from "@/src/components/online-controls";
import Image from "next/image";
import { useCallback,useEffect,useRef,useState } from "react";
import { Bell,Check,MapPin,Plane,Trash2,Users } from "lucide-react";

export type InvitationNotification = {
  id:string;
  invitation_type:"trip"|"trip_idea";
  trip_id:string|null;
  trip_idea_id:string|null;
  created_at:string;
  trip_name:string;
  destination:string;
  cover_image_url:string|null;
  owner_name:string;
  owner_email:string;
  owner_avatar_url:string|null;
};

type InvitationResult={id:string;invitation_type:"trip"|"trip_idea";trip_id:string|null;trip_idea_id:string|null};

async function readResponse(response:Response){
  const data=await response.json().catch(()=>({}));
  if(!response.ok)throw new Error(data.error||"ดำเนินการไม่สำเร็จ");
  return data;
}

export function InvitationNotifications({onChanged}:{onChanged?:(result:InvitationResult)=>void|Promise<void>}){
  const rootRef=useRef<HTMLDivElement>(null);
  const [items,setItems]=useState<InvitationNotification[]>([]);
  const [open,setOpen]=useState(false);
  const [loading,setLoading]=useState(false);
  const requestRef=useRef(0);
  const awaitingOpenRef=useRef(false);
  const [busyId,setBusyId]=useState("");
  const [error,setError]=useState("");
  const [toast,setToast]=useState("");
  useEffect(()=>{if(!toast)return;const timer=window.setTimeout(()=>setToast(""),2800);return()=>window.clearTimeout(timer)},[toast]);
  const load=useCallback(async(initial=false)=>{
    const requestId=++requestRef.current;
    setLoading(true);setError("");
    try{
      const data=await readResponse(await fetch("/api/invitations",{cache:"no-store",headers:initial?{"X-Tab-Read":"1"}:undefined}));
      if(requestId!==requestRef.current)return;
      const next=Array.isArray(data)?data:[];
      setItems(next);
      if(!next.length)setOpen(false);
      if(awaitingOpenRef.current){awaitingOpenRef.current=false;setToast(next.length?"":"ยังไม่มีการแจ้งเตือนใหม่");setOpen(next.length>0)}
    }catch{
      if(requestId===requestRef.current){setError("โหลดคำเชิญไม่สำเร็จ กรุณาลองอีกครั้ง");if(awaitingOpenRef.current){awaitingOpenRef.current=false;setToast("โหลดการแจ้งเตือนไม่สำเร็จ กรุณาลองอีกครั้ง")}}
    }finally{if(requestId===requestRef.current)setLoading(false)}
  },[]);
  useEffect(()=>{
    const initialLoad=window.setTimeout(()=>void load(true),0);
    const refresh=()=>void load();
    const visibility=()=>{if(document.visibilityState==="visible")void load()};
    window.addEventListener("focus",refresh);
    window.addEventListener("invitation-notifications:refresh",refresh);
    document.addEventListener("visibilitychange",visibility);
    return()=>{
      window.clearTimeout(initialLoad);
      requestRef.current++;
      window.removeEventListener("focus",refresh);
      window.removeEventListener("invitation-notifications:refresh",refresh);
      document.removeEventListener("visibilitychange",visibility);
    };
  },[load]);
  useEffect(()=>{
    if(!open)return;
    const outside=(event:PointerEvent)=>{if(!rootRef.current?.contains(event.target as Node))setOpen(false)};
    const escape=(event:KeyboardEvent)=>{if(event.key==="Escape")setOpen(false)};
    document.addEventListener("pointerdown",outside);
    document.addEventListener("keydown",escape);
    return()=>{document.removeEventListener("pointerdown",outside);document.removeEventListener("keydown",escape)};
  },[open]);
  async function respond(invitation:InvitationNotification,method:"PATCH"|"DELETE"){
    setBusyId(invitation.id);setError("");
    try{
      const result=await readResponse(await fetch(`/api/invitations/${invitation.id}`,{method})) as InvitationResult;
      const next=items.filter(item=>item.id!==invitation.id);
      setItems(next);
      if(!next.length)setOpen(false);
      if(method==="PATCH"){
        sessionStorage.setItem(`invitation:accepted:${result.invitation_type}`,"1");
        await onChanged?.(result);
      }
    }catch(caught){setError(caught instanceof Error?caught.message:"ดำเนินการไม่สำเร็จ")}
    finally{setBusyId("")}
  }
  const hasItems=items.length>0;
  return <div className="invitation-notification" ref={rootRef}>
    <AppButton onlineOnly variant="toolbar" className="home-notification-btn" type="button" onClick={()=>{if(!hasItems){if(loading){awaitingOpenRef.current=true;setToast("กำลังตรวจสอบการแจ้งเตือน…")}else{setToast(error || "ยังไม่มีการแจ้งเตือนใหม่");if(error){awaitingOpenRef.current=true;void load()}}return}setOpen(value=>!value);if(!open)void load()}} aria-label="การแจ้งเตือน" title="การแจ้งเตือน" aria-expanded={open} aria-haspopup="dialog"><Bell size={24}/>{hasItems?<i className="notification-dot"/>:null}</AppButton>
    {open?<section className="invitation-popover" role="dialog" aria-label="คำเชิญใหม่">
      <div className="invitation-popover-list">
        {items.map(invitation=><article className="invitation-popover-card" key={invitation.id}>
          <Image src={invitation.cover_image_url||"/travel-postcard-fallback.jpg"} alt="" width={62} height={62} unoptimized/>
          <div className="invitation-popover-copy"><span className={`invitation-kind is-${invitation.invitation_type}`}>{invitation.invitation_type==="trip_idea"?<Users size={11}/>:<Plane size={11}/>} {invitation.invitation_type==="trip_idea"?"ทริปที่เล็งไว้":"ทริป"}</span><strong>{invitation.trip_name}</strong><small><MapPin size={10}/>{invitation.destination}</small><p>{invitation.owner_name||invitation.owner_email} เชิญคุณเข้าร่วม</p></div>
          <div className="invitation-popover-actions">
            <OnlineButton className="invitation-popover-accept" type="button" onClick={()=>void respond(invitation,"PATCH")} disabled={Boolean(busyId)} aria-label={`ยอมรับคำเชิญ ${invitation.trip_name}`} title="ยอมรับ" aria-busy={busyId===invitation.id}><Check size={21}/></OnlineButton>
            <OnlineButton className="invitation-popover-decline" type="button" onClick={()=>void respond(invitation,"DELETE")} disabled={Boolean(busyId)} aria-label={`ปฏิเสธคำเชิญ ${invitation.trip_name}`} title="ปฏิเสธ"><Trash2 size={21}/></OnlineButton>
          </div>
        </article>)}
      </div>
      {error?<p className="invitation-popover-error">{error}</p>:null}
    </section>:null}
    {toast && typeof document!=="undefined" ? <Toast info onRetry={()=>{setToast("");awaitingOpenRef.current=true;void load()}}>{toast}</Toast>:null}
  </div>;
}
