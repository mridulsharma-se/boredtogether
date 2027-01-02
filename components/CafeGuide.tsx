"use client";
import Link from "next/link";
import { useRef } from "react";
import { CircleHelp, X, MessagesSquare, Coffee, ChessKnight } from "lucide-react";

const features = [
  { icon: MessagesSquare, title: "Say hello", body: "Choose a nickname or let us pick one. General chat is public. Add each other as friends to chat privately." },
  { icon: Coffee, title: "Find a seat", body: "Open the lounge and tap the floor to move. Wave to another guest or take a seat by the window." },
  { icon: ChessKnight, title: "Play a game", body: "Find the chess table under Activities on your phone. Take a seat to play, or follow a match as a spectator." }
];

export function CafeGuide() {
  const dialog = useRef<HTMLDialogElement>(null);
  return <>
    <button className="guide-trigger" aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}>
      <CircleHelp size={18} aria-hidden/> How it works
    </button>
    <dialog className="profile-modal cafe-guide" ref={dialog} aria-labelledby="guide-title">
      <div className="dialog-head">
        <h2 id="guide-title">How it works</h2>
        <button className="icon-button" aria-label="Close guide" onClick={() => dialog.current?.close()}><X/></button>
      </div>
      {features.map(({icon: Icon, title, body}) => <div className="guide-step" key={title}>
        <span><Icon size={22} aria-hidden/></span>
        <div><strong>{title}</strong><p>{body}</p></div>
      </div>)}
      <p>For guests 18 and over. Read the <Link href="/guidelines">community rules</Link> and <Link href="/privacy">privacy policy</Link>.</p>
      <button className="primary wide" onClick={() => dialog.current?.close()}>Got it</button>
    </dialog>
  </>;
}
