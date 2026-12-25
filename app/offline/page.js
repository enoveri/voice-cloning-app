import { Bloom } from "@/components/bloom";
export const metadata = { title: "You're offline", robots: { index: false } };
export default function Offline() { return <main className="empty"><Bloom /><h1>You&apos;re offline</h1><p>Your voices and voiceovers are safe in your account. Reconnect, then open this page again.</p><a href="/studio" className="btn">Try again</a></main>; }
