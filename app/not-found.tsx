import Link from "next/link";

/** Page for unknown addresses. */
export default function NotFound() {
    return (
        <section>
            <h1>Seite nicht gefunden</h1>
            <p><Link prefetch={false} href="/">Zur Startseite</Link></p>
        </section>
    );
}
