import Link from "next/link";
import { BookOpen, Heart } from "lucide-react";
import { BrandMark } from "./Pixel";
import { CafeGuide } from "./CafeGuide";

export function Header({ home = false }: { home?: boolean }) {
  return <header className="site-header">
    <Link href="/" className="brand"><BrandMark size={40}/>Bored Together</Link>
    <nav aria-label="Main navigation">
      <Link href="/guidelines" className="rules-link"><BookOpen size={17} aria-hidden/> Guidelines</Link>
      {home && <CafeGuide/>}
    </nav>
  </header>;
}

export function Footer() {
  return <footer className="site-footer">
    <span><Heart size={15} aria-hidden/> Bored Together</span>
    <div><Link href="/privacy">Privacy</Link><Link href="/guidelines">Community rules</Link></div>
  </footer>;
}
