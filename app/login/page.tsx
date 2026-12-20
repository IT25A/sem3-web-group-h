"use client"

import { errorMessage } from "@/lib/error-message";
import { type SubmitEvent, useState } from "react";
import { authClient } from "@/lib/auth-client";
import { useRouter } from "next/navigation";
import AuthSwitch from "@/components/auth-switch";
import styles from "@/components/auth.module.css";

/** Login page with e-mail and password. */
export default function LoginPage() {
    const router = useRouter()
    const [error, setError] = useState("")

    /** Logs the user in and redirects to the home page. Shows the error message if it fails. */
    async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
        event.preventDefault()
        setError("")

        const form = new FormData(event.currentTarget)
        const { error } = await authClient.signIn.email({
            email: String(form.get("email")),
            password: String(form.get("password")),
        })

        if (error) {
            setError(errorMessage(error.message, "Die Anmeldung ist fehlgeschlagen."))
            return
        }
        router.push("/")
        // server components should see the new session
        router.refresh()
    }

    return (
        <section className={`card ${styles.auth}`}>
            <AuthSwitch active="login" />
            <h1>Anmelden</h1>
            <form method="post" onSubmit={handleSubmit}>
                <label>
                    E-Mail
                    <input type="email" name="email" autoComplete="email" required />
                </label>
                <label>
                    Passwort
                    <input type="password" name="password" autoComplete="current-password" required />
                </label>
                <button type="submit">Anmelden</button>
            </form>
            {error && <p role="alert">{error}</p>}
        </section>
    )
}
