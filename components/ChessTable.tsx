"use client";
import { Chess, type Square, type PieceSymbol } from "chess.js";
import { useEffect, useMemo, useState } from "react";
import { ChessPiece } from "./ChessPiece";
import { ChessKnight, Timer } from "lucide-react";
import type { Ack, ChessView } from "../lib/protocol";

type Move = {gameId:string;from:string;to:string;promotion?:"q"|"r"|"b"|"n"};
type Props = {game:ChessView|null;connected:boolean;now:number;onJoin:(ack:Ack)=>void;onLeave:(ack:Ack)=>void;onMove:(move:Move,ack:Ack)=>void};
const names:Record<PieceSymbol,string>={k:"king",q:"queen",r:"rook",b:"bishop",n:"knight",p:"pawn"};
const files="abcdefgh";
function clock(ms:number){const s=Math.max(0,Math.ceil(ms/1000));return `${Math.floor(s/60)}:${String(s%60).padStart(2,"0")}`;}

export function ChessTable({game,connected,now,onJoin,onLeave,onMove}:Props){
 const board=useMemo(()=>new Chess(game?.fen),[game?.fen]);
 const [selected,setSelected]=useState<Square|null>(null),[pending,setPending]=useState<{from:Square;to:Square}|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState("");
 useEffect(()=>{setSelected(null);setPending(null);},[game?.id,game?.fen,game?.me]);
 const legal=selected?board.moves({square:selected,verbose:true}):[];
 const mine=game?.me??null;
 const playersConnected=!!game?.white?.connected&&!!game?.black?.connected;
 const myTurn=!!game&&game.status==="playing"&&playersConnected&&mine===game.turn;
 const canMove=connected&&myTurn&&!busy;
 const flip=mine==="b";
 const rows=Array.from({length:8},(_,row)=>flip?row+1:8-row);
 const columns=flip?[...files].reverse():[...files];
 const squares=rows.flatMap(rank=>columns.map(file=>(file+rank) as Square));
 const canJoin=!game||game.status==="finished"||(game.status==="waiting"&&!mine&&!!game.white?.connected);

 function run(send:(ack:Ack)=>void){
  if(busy)return;
  setBusy(true);setError("");
  send(result=>{setBusy(false);if(!result.ok)setError(result.error||"Couldn't complete that action.");});
 }
 function move(from:Square,to:Square,promotion?:"q"|"r"|"b"|"n"){
  if(!game)return;
  run(ack=>onMove({gameId:game.id,from,to,...(promotion?{promotion}:{})},ack));
  setSelected(null);setPending(null);
 }
 function selectSquare(square:Square){
  if(!canMove || pending)return;
  const chosen=legal.filter(m=>m.to===square);
  if(selected&&chosen.length){
   if(chosen.some(m=>m.promotion)){setPending({from:selected,to:square});return;}
   move(selected,square);return;
  }
  const piece=board.get(square);
  setSelected(piece?.color===mine?(selected===square?null:square):null);
 }
 let status="Play a 10-minute game with a guest.";
 if(!connected)status="Reconnecting to the lounge…";
 else if(game?.result)status=game.result;
 else if(game?.status==="waiting")status=!game.white?.connected?"The first player is reconnecting…":mine?"Waiting for someone to join…":"A player is waiting. Join as Black.";
 else if(game?.status==="playing")status=!playersConnected?"A player is reconnecting…":mine?(myTurn?"Your move.":"Your opponent is thinking…"):(game.turn==="w"?"White":"Black")+" to move.";
 if(game?.check&&game.status==="playing"&&playersConnected)status+=" Check!";

 return <section id="chess-table" className="activity-panel chess-panel" aria-label="Chess">
  <div className="chess-heading">
   <h2><ChessKnight size={23} aria-hidden/>Chess</h2>
   <span className="chess-clock" aria-label="Time remaining">
    <Timer size={16} aria-hidden/>{game?.endsAt&&game.status==="playing"?clock(game.endsAt-now):"10 min"}
   </span>
  </div>
  <div className="chess-players">
   {([["white","w"],["black","b"]] as const).map(([side,color])=>
    <div className="chess-player" key={side} data-turn={game?.status==="playing"&&game.turn===color}>
     <i className={"chess-player-dot "+side} aria-hidden/>
     <span>{game?.[side]?.name || (side==="white"?"White":"Black")}</span>
     {mine===color&&<small>you</small>}
    </div>)}
  </div>
  <div className="board-stage">
  <div className="chess-board" role="group" aria-label="Chess board">
   {squares.map((square,index)=>{
    const piece=board.get(square),legalTarget=legal.some(m=>m.to===square),last=game?.lastMove&&(game.lastMove.from===square||game.lastMove.to===square);
    const label=(piece?(piece.color==="w"?"White ":"Black ")+names[piece.type]:"Empty square")+" on "+square+(selected===square?", selected":legalTarget?", legal destination":"");
    return <button type="button" key={square} className={"chess-square "+(((files.indexOf(square[0])+Number(square[1]))%2)?"dark":"light")+(selected===square?" selected":"")+(last?" last":"")+(legalTarget?" target":"")} disabled={!canMove||!!pending} aria-label={label} aria-pressed={selected===square} onClick={()=>selectSquare(square)}>
     {piece&&<ChessPiece type={piece.type} color={piece.color}/>}
     {legalTarget&&!piece&&<span className="chess-target" aria-hidden/>}
     {index%8===0&&<small className="chess-rank" aria-hidden>{square[1]}</small>}{index>=56&&<small className="chess-file" aria-hidden>{square[0]}</small>}
    </button>;
   })}
  </div>
  {pending&&<div className="chess-promotion" role="group" aria-label="Choose a promotion"><strong>Promote pawn to</strong>{(["q","r","b","n"] as const).map(p=><button type="button" key={p} className="secondary" aria-label={"Promote to "+names[p]} onClick={()=>move(pending.from,pending.to,p)}><ChessPiece color={mine||"w"} type={p}/><span>{names[p]}</span></button>)}<button type="button" className="chess-cancel" onClick={()=>setPending(null)}>Cancel</button></div>}
  </div>
  <div className="chess-info">
   <p className="chess-status" aria-live="polite">{status}</p>
   {game?.lastMove&&<small className="chess-last">Last move: {game.lastMove.from} → {game.lastMove.to}</small>}
   {error&&<p className="error" role="alert">{error}</p>}
  </div>
  <div className="chess-actions">
  {canJoin&&<button type="button" className="primary wide" disabled={!connected||busy} onClick={()=>run(onJoin)}>{game?.status==="waiting"?"Join game":"Play chess"}</button>}
  {mine&&game?.status!=="finished"&&<button type="button" className="secondary wide" disabled={!connected||busy} onClick={()=>{if(game?.status!=="playing"||window.confirm("Resign this game?"))run(onLeave);}}>{game?.status==="playing"?"Resign":"Leave table"}</button>}
  {game?.status==="playing"&&!mine&&<small>Two people are playing. You’re watching.</small>}
  </div>
 </section>;
}
