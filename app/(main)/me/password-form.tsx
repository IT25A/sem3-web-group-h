"use client"
import { errorMessage } from "@/lib/error-message";
import {useRouter} from "next/navigation";
import {useRef, useState} from "react";
import styles from "./profile.module.css";

/** Button and dialog to change the password. email is for password managers. */
export function ChangePasswordForm({ email }: { email: string }) {
    const router = useRouter();
    const dialog = useRef<HTMLDialogElement>(null);
    const [error, setError] = useState("");
    /** Saves the new password and closes the dialog, which stays open if saving fails. */
    async function changePassword(formData: FormData){
        const newPassword= formData.get("newPassword");
        const currentPassword= formData.get("currentPassword");
        setError("")
        const res = await fetch("/backend/user/password", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({"newPassword": newPassword, "currentPassword": currentPassword}),
        });
        if (!res.ok) {
            const body = await res.json().catch(() => ({}))
            setError(errorMessage(body.error, "Das Passwort konnte nicht geändert werden."))
            return
        }
        router.refresh()
        dialog.current?.close()
    }

    return (
        <>
            <button type="button" className={`btn-quiet ${styles.edit}`} onClick={() => { setError(""); dialog.current?.showModal() }} aria-label="Passwort ändern">
                Ändern
            </button>
            <dialog ref={dialog} className={styles.dialog} aria-labelledby="password-title">
                <h2 id="password-title">Passwort ändern</h2>
                <form action={changePassword}>
                    {/* tells password managers which account the new password belongs to */}
                    <input type="text" name="username" autoComplete="username" value={email} readOnly hidden />
                    <input type="password" name="currentPassword" autoComplete="current-password" aria-label="Aktuelles Passwort" placeholder="Aktuelles Passwort" required />
                    <input type="password" name="newPassword" autoComplete="new-password" aria-label="Neues Passwort" placeholder="Neues Passwort (min. 8 Zeichen)" minLength={8} maxLength={128} required />
                    {error && <p role="alert">{error}</p>}
                    <div className={styles.dialogActions}>
                        <button type="button" className={styles.cancel} onClick={() => dialog.current?.close()}>Abbrechen</button>
                        <button type="submit">Speichern</button>
                    </div>
                </form>
            </dialog>
        </>
    )
}
