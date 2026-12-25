"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Brand } from "@/components/brand";
import { Gear, Pen, People, Stack } from "@/components/icons";
import { useStudio } from "./context";
const TABS = [["/studio", "Create", Pen], ["/studio/voices", "Voices", People], ["/studio/library", "Library", Stack], ["/studio/account", "Account", Gear]];
export default function Nav() {
  const at = usePathname();
  const { usage, plan } = useStudio();
  return (
    <div className="rail">
      <Brand href="/studio" />
      <nav aria-label="Studio">{TABS.map(([href, label, Icon]) => <Link key={href} href={href} aria-current={at === href ? "page" : undefined}><Icon />{label}</Link>)}</nav>
      <div className="rail-use"><span>{(plan.chars_per_month - usage.chars_used).toLocaleString()} characters left</span><meter min="0" max={plan.chars_per_month} value={usage.chars_used} aria-label="Characters used this month" /><small>{plan.name} plan, resets monthly</small></div>
    </div>
  );
}
