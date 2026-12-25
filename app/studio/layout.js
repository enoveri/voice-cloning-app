import { StudioProvider } from "./context";
import Nav from "./nav";
export const metadata = { title: "Studio", robots: { index: false } };
export default function Layout({ children }) { return <StudioProvider><div className="studio"><Nav /><main>{children}</main></div></StudioProvider>; }
