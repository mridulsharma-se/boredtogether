import type { Person } from "../lib/protocol";
import { PixelAvatar } from "./Pixel";
import { useEffect, useRef } from "react";
const stars = [[53,22],[84,43],[129,17],[162,54],[204,28],[246,16],[288,41],[334,22],[365,52],[416,15],[469,38],[505,18],[554,46],[603,24]];
export function CafeScene({people, self, onMove, environment="night"}: {
 people:Person[];
 self:string;
 onMove:(x:number,y:number)=>void;
 environment?:"day"|"night";
}) {
 const ref=useRef<HTMLDivElement>(null);
 useEffect(()=>{
  const key=(e:KeyboardEvent)=>{
   if (!ref.current?.getClientRects().length || (e.target as HTMLElement)?.closest("input,textarea,select,button,dialog")) return;
   const p=people.find(v=>v.id===self); if (!p) return;
   const delta:Record<string,[number,number]>={ArrowLeft:[-.035,0],ArrowRight:[.035,0],ArrowUp:[0,-.035],ArrowDown:[0,.035],a:[-.035,0],d:[.035,0],w:[0,-.035],s:[0,.035]};
   if (delta[e.key]) { e.preventDefault(); const [dx,dy]=delta[e.key]; onMove(Math.min(.96,Math.max(.04,p.x+dx)),Math.min(.92,Math.max(.48,p.y+dy))); }
  };
  window.addEventListener("keydown",key); return ()=>window.removeEventListener("keydown",key);
 },[people,self,onMove]);
 return <div className="cafe-scene" data-light={environment} ref={ref} onClick={e=>{
  if (!ref.current || (e.target as HTMLElement).closest("button")) return;
  const r=ref.current.getBoundingClientRect(); const x=(e.clientX-r.left)/r.width, y=(e.clientY-r.top)/r.height;
  if(y>=.48) onMove(Math.min(.96,Math.max(.04,x)),Math.min(.92,Math.max(.48,y)));
 }}>
 <img className="cafe-art" src="/lounge.webp" draggable={false} alt="A pixel art café with six window seats overlooking the city"/>
 {people.map(p=><div key={p.id} className="scene-person" style={{left:p.x*100+"%",top:p.y*100+"%"}}>
   <span className={"person-name"+(p.id===self?" is-self":"")}>{p.id===self?"You · ":""}{p.name}</span>
   <PixelAvatar avatar={p.avatar} size={42}/>
   {p.mood&&<span className="person-mood">{p.mood}</span>}
 </div>)}
 </div>;
}
