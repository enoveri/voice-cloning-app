import "./studio.css";
import "./workspace.css";
import { StudioProvider } from "./context";
import Shell from "./shell";
export const metadata = { title: "Studio", robots: { index: false } };
export const viewport = { themeColor: "#151515" };
export default function Layout({ children }) { return <StudioProvider><Shell>{children}</Shell></StudioProvider>; }
