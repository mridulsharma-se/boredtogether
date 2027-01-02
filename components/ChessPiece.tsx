import type { PieceSymbol, Color } from "chess.js";

// A fixed viewBox keeps the same silhouette on platforms with emoji chess glyphs.
const figures = {
 p: <path d="M16 33Q20 29 20 23C12 17 16 7 24 7S36 17 28 23Q28 29 32 33Z"/>,
 r: <>
  <path d="M10 7H16V13H21V7H27V13H32V7H38V17L33 21V29L36 34H12L15 29V21L10 17Z"/>
  <path className="etch" d="M16 20H32M16 29H32"/>
 </>,
 n: <>
  <path d="M13 33Q13 28 24 22L25 17L18 22L12 26L7 22L12 13L17 10L18 4L23 8L28 6L28 9C38 12 38 26 36 34Z"/>
  <circle className="etch" cx="17" cy="15" r="1"/>
  <path className="etch" d="M28 13Q34 17 32 27"/>
 </>,
 b: <>
  <path d="M14 33L19 25Q8 18 24 7Q40 18 29 25L34 33Z"/>
  <circle cx="24" cy="6" r="3"/>
  <path className="etch" d="M20 14L25 20M19 26H29"/>
 </>,
 q: <>
  <path d="M14 33L7 13L17 21L16 9L22 19L24 6L27 19L33 9L31 21L41 13L34 33Z"/>
  <path className="etch" d="M15 28Q24 25 33 28"/>
  {[[7,13],[16,9],[24,6],[33,9],[41,13]].map(([cx,cy])=><circle key={cx} cx={cx} cy={cy} r="2.5"/>)}
 </>,
 k: <>
  <path d="M24 3V14M19 7H29" fill="none" strokeWidth="3.5"/>
  <path d="M14 34L13 28C0 12 16 9 20 16Q24 6 28 16C33 9 48 12 35 28L34 34Z"/>
  <path className="etch" d="M14 28Q24 24 34 28M24 16V22"/>
 </>
};

export function ChessPiece({type,color}:{type:PieceSymbol;color:Color}) {
 return <svg viewBox="0 0 48 48" aria-hidden="true" className={"chess-piece "+(color==="w"?"white":"black")}
   fill="currentColor" stroke="#282039" strokeWidth="2.1" strokeLinejoin="round" strokeLinecap="round">
   {figures[type]}
   <path d="M14 33H34L39 39V42H9V39Z"/>
   <path className="etch" d="M14 38H34"/>
 </svg>;
}
