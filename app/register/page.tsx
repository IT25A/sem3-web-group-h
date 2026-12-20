"use client"

import { errorMessage } from "@/lib/error-message";
import { useRouter } from "next/navigation";
import { type SubmitEvent, useState } from "react";
import { authClient } from "@/lib/auth-client";
import AuthSwitch from "@/components/auth-switch";
import styles from "@/components/auth.module.css";

/** Sign-up form for name, e-mail and password. Redirects to /me on success. */
export default function RegisterPage() {
    const router = useRouter()
    const [error, setError] = useState("")

    /** Creates the account with better-auth. Shows the error message if it fails. */
    async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
        event.preventDefault()
        setError("")

        const form = new FormData(event.currentTarget)
        const { error } = await authClient.signUp.email({
            name: String(form.get("name")),
            email: String(form.get("email")),
            password: String(form.get("password")),
        })

        if (error) {
            setError(errorMessage(error.message, "Die Registrierung ist fehlgeschlagen."))
            return
        }
        router.push("/me")
    }

    return (
        <section className={`card ${styles.auth}`}>
            <AuthSwitch active="register" />
            <h1>Konto erstellen</h1>
            <form method="post" onSubmit={handleSubmit}>
                <label>
                    Name
                    <input type="text" name="name" autoComplete="name" required />
                </label>
                <label>
                    E-Mail
                    <input type="email" name="email" autoComplete="email" required />
                </label>
                <label>
                    Passwort
                    <input type="password" name="password" autoComplete="new-password" minLength={8} required />
                </label>
                <button type="submit">Registrieren</button>
            </form>
            {error && <p role="alert">{error}</p>}
        </section>
    )
}
