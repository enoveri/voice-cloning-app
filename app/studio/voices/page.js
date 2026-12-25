import Voices from "./voices";
export const metadata = { title: "Voices" };
export default async function Page({ searchParams }) { return <Voices adding={!!(await searchParams).add} />; }
