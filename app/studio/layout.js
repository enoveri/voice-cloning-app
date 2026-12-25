import "./studio.css";
import { StudioProvider } from "./context";
import Shell from "./shell";
export const metadata = { title: "Studio", robots: { index: false } };
export const viewport = { themeColor: "#ffffff" };
export default function Layout({ children }) { return <StudioProvider><Shell>{children}</Shell></StudioProvider>; }
