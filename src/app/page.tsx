import { redirect } from "next/navigation"

/** The demo opens on Vista de la línea: the whole corridor first, then the patrol detail. */
export default function Home() {
	redirect("/linea")
}
