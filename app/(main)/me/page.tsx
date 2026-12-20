import { auth } from "@/lib/auth"; // path to your Better Auth server instance
import { headers } from "next/headers";

import Image from "next/image";
import { Suspense } from "react";
import { EmailForm } from "./email-form";
import { ChangePasswordForm } from "./password-form";
import Link from "next/link";
import styles from "./profile.module.css";

const placeholderColors = ["teal", "yellow", "purple", "peach", "blue"]

/** Turns a text into a number, the same text always gives the same number. */
function hashString(value: string) {
    let hash = 0
    for (let i = 0; i < value.length; i++) {
        hash = (hash * 31 + value.charCodeAt(i)) >>> 0
    }
    return hash
}

/** Placeholder profile picture, the color depends on the user id. */
function Profilepicture({ userId }: { userId: string }) {
    const color = placeholderColors[hashString(userId) % placeholderColors.length]

    return (
        <span className={`${styles.avatar} ${styles[color]}`}>
            <Image src={"/assets/user_icon.svg"} alt={"Profilbild"} height={200} width={200} unoptimized/>
        </span>
    )
}


/** Profile page. Sets the Suspense boundary because the session is only known at runtime. */
export default function page() {
    return (
        <Suspense fallback={<p>Lädt...</p>}>
            <Account />
        </Suspense>
    )
}

/** Shows name, e-mail and the edit forms, or a link to the login if nobody is logged in. */
async function Account() {
    const session = await auth.api.getSession({
        headers: await headers() // you need to pass the headers object.
    })
    if (!session) return (<p><Link prefetch={false} href="/login">Einloggen</Link>, um dein Profil zu sehen.</p>);
    // ive decided against personalized Profile Pictures, although we probably would have the possibilities,
    // since we'd either have to store them or load them from unknown source
    return (
        <section className={`card ${styles.profile}`}>
            <Profilepicture userId={session.user.id} />
            <h1>{session.user.name}</h1>
            <div className={`panel ${styles.row}`}>
                <div>
                    <span className={styles.label}>E-Mail</span>
                    <span className={styles.value}>{session.user.email}</span>
                </div>
                <EmailForm email={session.user.email} />
            </div>
            <div className={`panel ${styles.row}`}>
                <div>
                    <span className={styles.label}>Passwort</span>
                    <span className={styles.value}>••••••••</span>
                </div>
                <ChangePasswordForm email={session.user.email} />
            </div>
        </section>
    )
}
