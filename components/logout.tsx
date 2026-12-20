"use client"

import {authClient} from "@/lib/auth-client";
import {useRouter} from "next/navigation";
import styles from "./logout.module.css";

/** Shows "Abmelden" or "Anmelden" depending on the current session. */
export default function Logout() {
    const router = useRouter()
    // updates itself after sign-up, login and logout
    const {data: session, isPending} = authClient.useSession()

    /** Logs the user out and redirects to the login. */
    async function handleLogout() {
        await authClient.signOut({
            fetchOptions: {
                onSuccess: () => {
                    router.push("/login");
                }
            }
        });
    }

    // no wrong button should flash while the status is unknown
    if (isPending) return null;

    return session ? (
        <button onClick={handleLogout} type="button" className={`${styles.button} ${styles.logout}`}>
            Abmelden
        </button>
    ) : (
        <button onClick={() => router.push("/login")} type="button" className={styles.button}>
            Anmelden
        </button>
    );
}
