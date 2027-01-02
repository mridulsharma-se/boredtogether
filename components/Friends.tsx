"use client";
import { ArrowUp } from "lucide-react";
import {useCallback,useEffect,useRef,useState} from "react";
import {type Contact,type PrivateMessage} from "../lib/social";
import type {Guest,Person} from "../lib/protocol";
import {decryptMessage,encryptMessage,fingerprint,pinContact,sharedKey} from "../lib/private-crypto";
import {PixelAvatar} from "./Pixel";
import {useKeepChatBottom} from "./useChatViewport";
import {TranslatedText} from "./TranslatedText";
import {socialRequest,type FriendsState} from "./useFriends";
type OpenMessage=PrivateMessage&{text:string|null};
export function Friends({guest,version,translation,onBack,onChange,people,blocked,focus,social}:{guest:Guest;version:number;translation:boolean;onBack:()=>void;onChange:()=>void;people:Person[];blocked:string[];focus:Contact|null;social:FriendsState}){
 const {list,ready,identity,keyError,ownFingerprint,refresh,error:loadError}=social;
 const [error,setError]=useState(""),[selected,setSelected]=useState<string|null>(()=>focus&&list.some(f=>f.contact.id===focus.id&&f.status==="accepted")?focus.id:null),[draft,setDraft]=useState(""),[messages,setMessages]=useState<OpenMessage[]>([]),[busy,setBusy]=useState(false),[key,setKey]=useState<CryptoKey|null>(null),[otherFingerprint,setOtherFingerprint]=useState(""),[unread,setUnread]=useState(false);
 const [report,setReport]=useState<OpenMessage|null>(null),[reason,setReason]=useState("");
 const scroll=useRef<HTMLDivElement>(null),nearBottom=useRef(true),lastId=useRef("");
 useKeepChatBottom(scroll,nearBottom,!!selected);
 const alive=useRef(true),historySeq=useRef(0);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
 useEffect(()=>{if(focus)setSelected(list.some(f=>f.contact.id===focus.id&&f.status==="accepted")?focus.id:null);},[focus]);
 const available=people.filter(p=>p.id!==guest.id&&!blocked.includes(p.id)&&!list.some(f=>f.contact.id===p.id));
 const suggestions:Contact[]=focus&&focus.id!==guest.id&&!blocked.includes(focus.id)&&!list.some(f=>f.contact.id===focus.id)?[focus,...available.filter(p=>p.id!==focus.id)]:available;
 const contact=list.find(f=>f.contact.id===selected&&f.status==="accepted");
 const peerKey=contact?.publicKey;
 useEffect(()=>{setKey(null);setMessages([]);setOtherFingerprint("");setDraft("");setReport(null);lastId.current="";nearBottom.current=true;setUnread(false);let live=true;if(!selected||!identity||!peerKey)return; (async()=>{try{await pinContact(guest.id,selected,peerKey);const [k,f]=await Promise.all([sharedKey(guest.id,identity,selected,peerKey),fingerprint(peerKey)]);if(live){setKey(k);setOtherFingerprint(f);}}catch(e){if(live)setError(e instanceof Error?e.message:"Could not verify contact key");}})();return()=>{live=false;};},[selected,identity,peerKey,guest.id]);
 const refreshHistory=useCallback(async()=>{if(!selected||!key||!contact)return;const seq=++historySeq.current;try{const data=await socialRequest(undefined,selected) as {messages:PrivateMessage[]};const decoded=await Promise.all(data.messages.map(async m=>({...m,text:await decryptMessage(key,m).catch(()=>null)})));if(alive.current&&seq===historySeq.current)setMessages(decoded);}catch(e){if(alive.current&&seq===historySeq.current)setError(e instanceof Error?e.message:"Could not read conversation");}},[selected,key,contact?.contact.id]);
 useEffect(()=>{void refreshHistory();return()=>{historySeq.current++;};},[refreshHistory,version]);
 useEffect(()=>{if(!selected||!key)return;const timer=setInterval(()=>{if(document.visibilityState==="visible")void refreshHistory();},9000);return()=>clearInterval(timer);},[selected,key,refreshHistory]);
 useEffect(()=>{const id=messages.at(-1)?.id;if(id&&id!==lastId.current){if(nearBottom.current&&scroll.current)scroll.current.scrollTop=scroll.current.scrollHeight;else setUnread(true);lastId.current=id;}},[messages]);
 useEffect(()=>{if(ready&&selected&&!contact){setSelected(null);setMessages([]);setKey(null);}},[ready,selected,contact]);
 async function act(action:string,target:string){setError("");setBusy(true);try{await socialRequest({action,target});await refresh();onChange();if(action==="block"||action==="remove"){setSelected(null);setMessages([]);}}catch(e){setError(e instanceof Error?e.message:"Could not update friends");}finally{setBusy(false);}}
 async function send(){if(!key||!selected||busy||!draft.trim())return;const text=draft.trim();setBusy(true);setError("");try{await socialRequest(await encryptMessage(key,guest.id,selected,text));setDraft(d=>d===text||d.trim()===text?"":d);await refreshHistory();}catch(e){setError(e instanceof Error?e.message:"Could not send");}finally{setBusy(false);}}
 async function submitReport(){if(!report||!selected||!report.text||reason.trim().length<3)return;setBusy(true);try{await socialRequest({action:"report",target:selected,id:report.id,reason,text:report.text});setReport(null);setReason("");setError("Report submitted for review.");}catch(e){setError(e instanceof Error?e.message:"Could not report");}finally{setBusy(false);}}
 return <div className="friends-panel" data-conversation={contact?"open":"list"}>
  {contact?<><div className="private-heading"><button className="secondary" onClick={()=>{setSelected(null);setError("");}} aria-label="Back to friends">←</button><PixelAvatar avatar={contact.contact.avatar} size={32}/><div><strong>{contact.contact.name}</strong><small>Private conversation</small></div><button className="secondary" disabled={busy} onClick={()=>{if(window.confirm("Block this friend and end the friendship?"))void act("block",contact.contact.id);}}>Block</button></div>
   <div className="private-security">{key?"🔒 End-to-end encrypted on these devices.":!peerKey?"Waiting for your friend’s browser to enable encryption.":keyError||"Preparing secure conversation…"} {key&&<details><summary>Verify encryption keys</summary><div className="fingerprints"><p>Compare these public fingerprints with your friend through a separate trusted channel.</p><small>Your public fingerprint</small><code>{ownFingerprint}</code><small>Their public fingerprint</small><code>{otherFingerprint}</code></div></details>}</div>
   <div className="message-scroll private-scroll" role="log" aria-label="Private message history" ref={scroll} onScroll={()=>{const el=scroll.current;if(!el)return;nearBottom.current=el.scrollHeight-el.scrollTop-el.clientHeight<45;if(nearBottom.current)setUnread(false);}}>
    {key&&!messages.length&&<div className="chat-empty"><strong>It's just the two of you.</strong><span>Say hello whenever you're ready.</span></div>}
    {messages.map(m=><article key={m.id} className={"private-message "+(m.sender===guest.id?"mine":"theirs")}><div className="private-bubble">{m.text===null?<p>Unable to decrypt this message.</p>:<TranslatedText text={m.text} enabled={translation&&m.sender!==guest.id} privateText/>}<time>{new Date(m.created).toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"})}</time>{m.sender!==guest.id&&m.text!==null&&<button className="translation-link" onClick={()=>{setReport(m);setReason("");}}>Report</button>}</div></article>)}
   </div>
   {unread&&<button className="unread" onClick={()=>{if(scroll.current)scroll.current.scrollTop=scroll.current.scrollHeight;setUnread(false);}}>New messages ↓</button>}
   {report&&<form className="private-report" onSubmit={e=>{e.preventDefault();void submitReport();}}><strong>Report this message?</strong><small>The selected plaintext and reason will be sent to moderators. Other private messages remain encrypted.</small><textarea aria-label="Report reason" value={reason} maxLength={300} onChange={e=>setReason(e.target.value)} placeholder="What happened?" required minLength={3}/><div><button type="button" className="secondary" onClick={()=>setReport(null)}>Cancel</button><button className="primary" disabled={busy||reason.trim().length<3}>Send report</button></div></form>}
   {error&&<p role="status" className="private-error">{error}</p>}
   <form className="chat-form" onSubmit={e=>{e.preventDefault();void send();}}><div className="compose"><input inputMode="text" enterKeyHint="send" autoComplete="off" aria-label="Private message" placeholder={key?"Write privately…":"Encryption not ready"} maxLength={500} disabled={!key} value={draft} onChange={e=>setDraft(e.target.value)}/><button className="primary" aria-label="Send" onPointerDown={e=>{if(document.activeElement===e.currentTarget.parentElement?.querySelector("input"))e.preventDefault();}} disabled={!key||busy||!draft.trim()}><ArrowUp size={22} strokeWidth={2.5} aria-hidden/></button></div><small>Recent 100 messages · kept up to 30 days.</small></form>
  </>:<><div className="friends-intro"><h3>Friends</h3><p>Add people you meet in the café. No codes needed.</p></div>
   {keyError?<p className="private-error" role="status">{keyError}</p>:identity?<p className="private-security">🔒 Private encryption ready on this browser.</p>:ready?<p className="private-security">Preparing private encryption…</p>:null}
   {(error||loadError)&&<div className="friend-load-error" role="status"><p className="private-error">{error||loadError}</p><button className="secondary" onClick={()=>{setError("");void refresh();}}>Retry</button></div>}
   <div className="friends-list" aria-label="Friends and requests">
    {!ready&&!loadError?<p>Loading friends…</p>:ready&&<>
     <h4 className="friend-section-title">Your friends & requests</h4>
     {!list.length?<p className="friend-empty">No friends yet.</p>:list.map(f=><article key={f.contact.id} className="friend-row"><PixelAvatar avatar={f.contact.avatar} size={32}/><div className="friend-info"><strong>{f.contact.name}</strong><small>{f.status==="incoming"?"Wants to be friends":f.status==="outgoing"?"Request sent":people.some(p=>p.id===f.contact.id)?"Online":"Friend"}</small></div><div className="friend-actions">{f.status==="accepted"?<button className="secondary" onClick={()=>{setError("");setSelected(f.contact.id);}}>Chat</button>:f.status==="incoming"?<button className="primary" disabled={busy} onClick={()=>void act("accept",f.contact.id)}>Accept</button>:null}<details><summary aria-label={"Options for "+f.contact.name}>···</summary><div className="friend-menu"><button disabled={busy} onClick={()=>void act("remove",f.contact.id)}>{f.status==="incoming"?"Decline":f.status==="outgoing"?"Cancel request":"Remove friend"}</button><button disabled={busy} onClick={()=>{if(window.confirm("Block this guest?"))void act("block",f.contact.id);}}>Block</button></div></details></div></article>)}
     <h4 className="friend-section-title">People you can add</h4>
     {!suggestions.length?<p className="friend-empty">Nobody new in the café right now.</p>:suggestions.map(p=><article className="friend-row" key={p.id}><PixelAvatar avatar={p.avatar} size={32}/><div className="friend-info"><strong>{p.name}</strong><small>{people.some(person=>person.id===p.id)?"In the café":"From public chat"}</small></div><button className="primary friend-quick-add" disabled={busy} aria-label={"Add "+p.name+" as friend"} onClick={()=>void act("request",p.id)}>+ Add</button></article>)}
    </>}
   </div>
   <p className="friends-footnote">Your name, friends and encryption keys are linked to this browser. Keep your browser data to retain access.</p>
  </>}
 </div>;
}
