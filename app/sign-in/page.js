import SignIn from "./form";
export const metadata = { title: "Sign in" };
export default async function Page({ searchParams }) { const q = await searchParams; return <SignIn start={q.new ? "up" : "in"} />; }
