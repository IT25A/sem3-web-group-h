import Link from "next/link";
import styles from "./auth.module.css";

/** Switch between login and sign-up. */
export default function AuthSwitch({ active }: { active: "login" | "register" }) {
    return (
        <nav className={styles.switch} aria-label="Anmelden oder registrieren">
            <Link href="/login" aria-current={active === "login" ? "page" : undefined}>Anmelden</Link>
            <Link href="/register" aria-current={active === "register" ? "page" : undefined}>Registrieren</Link>
        </nav>
    );
}
