"use client";
import { ROOM_CAPACITY } from "../lib/protocol";
import { usePublicData } from "./usePublicData";
import { useAppViewport } from "./useAppViewport";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight } from "lucide-react";
import {loadGuestSession} from "../lib/device-session";
import { Consent } from "./Consent";
export function Home() {
 useAppViewport();
 const {data, error} = usePublicData("status", 10_000);
 const [consent,setConsent]=useState(false), [checking,setChecking]=useState(false);
 const router=useRouter();
 async function enter() {
  if(checking)return;
  setChecking(true);
  try {
   if(await loadGuestSession()) {router.push("/lounge");return;}
  } catch {/* A new or temporarily unavailable session can use the normal consent flow. */}
  finally {setChecking(false);}
  setConsent(true);
 }
 const full = data?.full && !data.canJoin;
 return <main className="welcome">
   <picture className="rooftop" aria-hidden="true">
     <source media="(max-width: 620px) and (orientation:portrait)" srcSet="/rooftop-phone.webp"/>
     <img src="/rooftop.webp" fetchPriority="high" alt="" width="1774" height="887"/>
   </picture>
   <div className="welcome-copy">
     <div className="cafe-count" role="status">
       <i className={data ? "live-dot" : "live-dot offline"}/>
       {error ? "Count unavailable" : data
         ? data.online+" / "+(data.capacity ?? ROOM_CAPACITY)+" in the lounge"
         : "Checking the lounge…"}
     </div>
     <h1><i aria-hidden/>bored<span>?</span><i aria-hidden/></h1>
     <p>someone else probably is too.</p>
     <button className="primary enter-cafe" disabled={checking} onClick={enter}>
       {checking ? "Opening…" : "Let's be bored together"}<ArrowRight size={22} strokeWidth={2.5} aria-hidden/>
     </button>
     <small>{full ? "The café is full right now. Check back soon." : "No account needed  ·  18+ only"}</small>
   </div>
   {consent && <Consent onClose={()=>setConsent(false)} onEnter={()=>{setConsent(false);router.push("/lounge");}}/>}
 </main>;
}
