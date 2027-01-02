"use client";
import {useEffect,useState,type RefObject} from "react";
/** Size the current screen to the visible part of an embedded browser. */
export function useAppViewport(active = true) {
 const [mode,setMode] = useState({keyboard:false,compact:false});
 useEffect(() => {
  if (!active) return;
  const root = document.documentElement;
  const viewport = window.visualViewport;
  const timers = new Set<ReturnType<typeof setTimeout>>();
  let frame = 0;
  let restingHeight = 0;
  let previousWidth = 0;
  let keyboardHeight = 0;
  function measure() {
   // Leave pinch zoom and panning to the browser.
   if (viewport && viewport.scale > 1.05) return;
   const layout = window.innerHeight;
   const visible = Math.floor(viewport?.height || layout);
   if (visible < 1 || layout < 1) return;
   if (Math.abs(window.innerWidth - previousWidth) > 80) {
    previousWidth = window.innerWidth;
    restingHeight = 0;
    keyboardHeight = 0;
   }
   const el = document.activeElement;
   const typing = !!el?.closest(".chat-panel") &&
    ((el instanceof HTMLInputElement && !el.readOnly && !el.disabled && el.type === "text") ||
     el instanceof HTMLTextAreaElement);
   const keyboard = typing && (restingHeight - visible > 84 || visible < 440);
   // Android WebViews can keep the old, panned keyboard rectangle on blur.
   // Ignore only that stale height, not a shorter viewport from browser controls.
   if (keyboard) keyboardHeight = visible;
   else if (visible !== keyboardHeight) keyboardHeight = 0;
   const stale = !typing && keyboardHeight === visible && layout - visible > 84;
   const height = stale ? layout : Math.min(layout,visible);
   const top = stale ? 0 : Math.max(0,Math.min(layout-height,viewport?.offsetTop ?? 0));
   if (!keyboard) restingHeight = height;
   // Prefer native dynamic viewport units during ordinary resizes. Apply
   // a JS cap only for overlays the CSS viewport doesn't account for.
   if (height < layout || !CSS.supports("height","100dvh")) {
    root.style.setProperty("--visible-height",height+"px");
   } else {
    root.style.removeProperty("--visible-height");
   }
   root.style.setProperty("--visual-top",top+"px");
   const compact = keyboard || height < 560;
   setMode(old => old.keyboard===keyboard && old.compact===compact ? old : {keyboard,compact});
  }
  function schedule() {
   cancelAnimationFrame(frame);
   frame = requestAnimationFrame(measure);
  }
  function settle() {
   schedule();
   for (const timer of timers) clearTimeout(timer);
   timers.clear();
   // A WebView may finish animating the toolbar without another resize event.
   for (const delay of [120,350,800]) timers.add(setTimeout(schedule,delay));
  }
  const events = new AbortController();
  const options = {signal:events.signal};
  measure();
  settle();
  viewport?.addEventListener("resize",schedule,options);
  viewport?.addEventListener("scroll",schedule,options);
  window.addEventListener("resize",settle,options);
  window.addEventListener("orientationchange",settle,options);
  window.addEventListener("pageshow",settle,options);
  document.addEventListener("focusin",settle,options);
  document.addEventListener("focusout",settle,options);
  document.addEventListener("visibilitychange",settle,options);
  return () => {
   events.abort();
   cancelAnimationFrame(frame);
   for (const timer of timers) clearTimeout(timer);
   root.style.removeProperty("--visible-height");
   root.style.removeProperty("--visual-top");
  };
 },[active]);
 return mode;
}
/** Preserve bottom-follow while the conversation's viewport shrinks or grows. */
export function useKeepChatBottom(scroll:RefObject<HTMLDivElement|null>,following:RefObject<boolean>,active:boolean){
 useEffect(()=>{if(!active||!scroll.current||!globalThis.ResizeObserver)return;const el=scroll.current;const observer=new ResizeObserver(()=>{if(following.current)el.scrollTop=el.scrollHeight;});observer.observe(el);return()=>observer.disconnect();},[scroll,following,active]);
}
