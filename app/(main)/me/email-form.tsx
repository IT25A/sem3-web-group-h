"use client"
import { errorMessage } from "@/lib/error-message";
import {useRouter} from "next/navigation";
import {useRef, useState} from "react";
import styles from "./profile.module.css";

/** Pencil icon for the edit button. */
function PencilIcon() {
    return (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M17 3l4 4L8 20l-5 1 1-5L17 3z" />
        </svg>
    )
}


/** Button and dialog to change the e-mail. */
export function EmailForm({ email }: { email: string }) {
    const router = useRouter();
    const dialog = useRef<HTMLDialogElement>(null);
    const [error, setError] = useState("");

    /** Saves the new e-mail and closes the dialog, which stays open if saving fails. */
    async function changeMail(formData: FormData) {
        const email= formData.get("email");
        setError("")
        const res = await fetch("/backend/user/email/", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({"newEmail": email}),
        });
        if (!res.ok) {
            const body = await res.json().catch(() => ({}))
            setError(errorMessage(body.error, "Die E-Mail konnte nicht geändert werden."))
            return
        }
        router.refresh()
        dialog.current?.close()
    }
    return (
        <>
            <button type="button" className={`btn-quiet ${styles.edit}`} onClick={() => { setError(""); dialog.current?.showModal() }} aria-label="E-Mail ändern">
                <PencilIcon />
                Ändern
            </button>
            <dialog ref={dialog} className={styles.dialog} aria-labelledby="email-title">
                <h2 id="email-title">E-Mail ändern</h2>
                <p>Aktuell: {email}</p>
                <form action={changeMail}>
                    <input type="email" name="email" autoComplete="email" aria-label="Neue E-Mail" placeholder="Neue E-Mail" required />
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
