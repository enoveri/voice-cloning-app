import Account from "./account";
export const metadata = { title: "Account" };
export default async function Page({ searchParams }) { return <Account showPlans={!!(await searchParams).plan} />; }
