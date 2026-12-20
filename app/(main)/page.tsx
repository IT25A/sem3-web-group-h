"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { QuizSummary } from "@/server/types";
import styles from "./quiz-list.module.css";

/** Loads public quizzes and shows them as fully clickable cards. */
export default function Home() {
    const [publicQuizzes, setPublicQuizzes] = useState<QuizSummary[]>([]);
    const [error, setError] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        /** Loads all public quizzes. */
        async function fetchQuizzes() {
            try {
                const response = await fetch("/backend/quizzes");
                if (!response.ok) {
                    throw new Error(`Fehler beim Laden der öffentlichen Quizze (Status: ${response.status})`);
                }
                const quizzes: QuizSummary[] = await response.json();
                setPublicQuizzes(quizzes);
            } catch (err) {
                setError((err as Error).message);
            } finally {
                setLoading(false);
            }
        }

        void fetchQuizzes();
    }, []);

    return (
        <section>
            <h2>Öffentliche Quizze</h2>
            {loading && <p className="muted">Lade Quizze...</p>}
            {error && <p role="alert">{error}</p>}
            {!loading && !error && publicQuizzes.length === 0 && (
                <p className="muted">Aktuell sind keine öffentlichen Quizze verfügbar.</p>
            )}
            {publicQuizzes.map((quiz) => (
                <Link prefetch={false} className={styles.link} href={`/quiz/${quiz.id}`} key={quiz.id}>
                    <article className={`card ${styles.quizCard}`}>
                        <h3>{quiz.name}</h3>
                        {quiz.description && <p>{quiz.description}</p>}
                        <span>{quiz.questionCount} Fragen</span>
                        <span className={styles.action}>Quiz starten →</span>
                    </article>
                </Link>
            ))}
        </section>
    );
}
