"use client";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, X } from "lucide-react";
import Link from "next/link";
import type { Guest } from "../lib/protocol";
import {NICKNAME_MAX} from "../lib/nicknames";
import {rememberedName,rememberGuest} from "../lib/device-session";
import {nicknameSchema} from "../lib/validation";
export function Consent({onClose,onEnter}: {onClose:()=>void;onEnter:(g:Guest)=>void}) {
 const [age,setAge]=useState(false), [rules,setRules]=useState(false), [busy,setBusy]=useState(false), [error,setError]=useState("");
 const [name,setName]=useState(()=>rememberedName());
 const invalidName=!!name.trim()&&!nicknameSchema.safeParse(name).success;
 const dialog=useRef<HTMLDialogElement>(null);
 useEffect(()=>{const d=dialog.current; d?.showModal(); return ()=>d?.close();},[]);
 async function enter() {
  setBusy(true); setError("");
  try {
   const r=await fetch("/api/session",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({age,rules,name:name.trim()||undefined})});
   const data=await r.json(); if(!r.ok) throw new Error(data.error || "Could not join");
   await rememberGuest(data.guest);
   onEnter(data.guest);
  } catch(e) {setError(e instanceof Error?e.message:"Could not join");} finally {setBusy(false);}
 }
 return <dialog ref={dialog} className="consent-dialog" onCancel={onClose} aria-labelledby="consent-title">
  <div className="dialog-head"><span className="eyebrow">Before you enter</span><button className="icon-button" onClick={onClose} aria-label="Close"><X/></button></div>
  <h2 id="consent-title">Welcome to the café</h2><p>Everyone in General can see your messages.</p>
  <label className="entry-name">Display name <span>(optional)</span><input aria-label="Display name (optional)" aria-describedby="entry-name-hint" value={name} maxLength={NICKNAME_MAX} placeholder="e.g. Alex or sleepycat" autoComplete="off" onChange={e=>{setName(e.target.value);setError("");}} aria-invalid={invalidName||undefined}/></label>
  <p className="entry-name-hint" id="entry-name-hint">{invalidName?"Use a nickname of 2–20 characters that isn't a staff name.":"Leave blank for a random name. Your nickname is permanent and stays on this browser."}</p>
  <label className="check-line"><input type="checkbox" checked={age} onChange={e=>setAge(e.target.checked)}/> I am 18 or older.</label>
  <label className="check-line"><input type="checkbox" checked={rules} onChange={e=>setRules(e.target.checked)}/> <span>I accept the <Link href="/guidelines" target="_blank">community rules</Link>.</span></label>
  {error&&<p role="alert" className="error">{error}</p>}
  <button className="primary wide" disabled={!age||!rules||busy||invalidName} onClick={enter}>{busy?"Joining…":"Enter the lounge"}<ArrowRight size={19} aria-hidden/></button>
  <small>No account needed. Age is self-declared.</small>
 </dialog>;
}
