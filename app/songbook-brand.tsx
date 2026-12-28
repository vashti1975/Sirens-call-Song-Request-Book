"use client";
import {useAppearance} from "./appearance-provider";
export default function SongbookBrand(){
  const {appearance}=useAppearance();
  if(appearance.logo==="/songbook-logo.webp" && appearance.title==="Siren\'s Call Songbook") return <div className="songbook-brand songbook-brand-official"><img src={appearance.logo} alt={appearance.title}/><p>{appearance.subtitle}</p></div>;
  return <div className="songbook-brand"><img src={appearance.logo||appearance.chibi} alt="" width={72} height={72}/><div><strong>{appearance.title}</strong><p>{appearance.subtitle}</p></div></div>;
}
