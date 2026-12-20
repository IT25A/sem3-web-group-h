"use client";

import Link from "next/link";
import Logout from "./logout";
import styles from "./site-navigation.module.css";

/**
 * Global navigation, also visible on the login and sign-up pages.
 * prefetch={false} here and on the page links: a prefetch preloads the CSS of the other pages,
 * and the browser logs a warning for each file the current page does not use.
 */
export default function SiteNavigation() {
    return (
        <header className={styles.header}>
            <nav className={styles.nav} aria-label="Hauptnavigation">
                <Link prefetch={false} className={styles.brand} href="/" aria-label="Quahut Startseite">
                    {/* SVG text stretches to the width set by the subtitle */}
                    <svg className={styles.brandTitle} viewBox="0 0 330 80" aria-hidden="true">
                        <text x="0" y="73" textLength="330" lengthAdjust="spacingAndGlyphs">Quahut</text>
                    </svg>
                    <span className={styles.brandSubtitle}>Willkommen bei Quahut</span>
                </Link>
                <div className={styles.links}>
                    <Link prefetch={false} className={styles.link} href="/">Startseite</Link>
                    <Link prefetch={false} className={styles.link} href="/my_quizzes">Meine Quizze</Link>
                    <Link prefetch={false} className={styles.link} href="/create/Quiz">Quiz erstellen</Link>
                    <Link prefetch={false} className={styles.link} href="/me">Profil</Link>
                </div>
            </nav>
            <Logout />
        </header>
    );
}
