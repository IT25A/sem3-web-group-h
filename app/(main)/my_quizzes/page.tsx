"use client";

import { errorMessage } from "@/lib/error-message";
import { useEffect, useState } from "react";
import Link from "next/link";
import type { QuizSummary } from "@/server/types";
import styles from "../quiz-list.module.css";

/** Shows the quizzes created by the logged-in user. */
export default function MyQuizzesPage() {
    const [myQuizzes, setMyQuizzes] = useState<QuizSummary[]>([]);
    const [isLoggedIn, setIsLoggedIn] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);
    const [deletingQuizId, setDeletingQuizId] = useState<number | null>(null);
    const [deleteError, setDeleteError] = useState<string | null>(null);

    useEffect(() => {
        /** Checks the login and loads the quizzes of the user. */
        async function fetchQuizzes() {
            try {
                const userResponse = await fetch("/backend/user/");
                if (userResponse.status === 401) {
                    setIsLoggedIn(false);
                    return;
                }
                if (!userResponse.ok) {
                    throw new Error(`Fehler beim Laden des Nutzers (Status: ${userResponse.status})`);
                }

                setIsLoggedIn(true);
                const quizzesResponse = await fetch("/backend/user/quizzes");
                if (!quizzesResponse.ok) {
                    throw new Error(`Fehler beim Laden der eigenen Quizze (Status: ${quizzesResponse.status})`);
                }
                const quizzes: QuizSummary[] = await quizzesResponse.json();
                setMyQuizzes(quizzes);
            } catch (err) {
                setError((err as Error).message);
            } finally {
                setLoading(false);
            }
        }

        void fetchQuizzes();
    }, []);

    /** Deletes a quiz of the user and removes it from the list. */
    async function deleteQuiz(quizId: number) {
        setDeletingQuizId(quizId);
        setDeleteError(null);
        try {
            const response = await fetch(`/backend/quizzes/${quizId}`, { method: "DELETE" });
            if (!response.ok) {
                let message = `Das Quiz konnte nicht gelöscht werden (Status: ${response.status}).`;
                try {
                    const body: { error?: string; message?: string } = await response.json();
                    message = errorMessage(body.error ?? body.message, message);
                } catch {
                    // The API may return an empty or non-JSON error response.
                }
                throw new Error(message);
            }
            setMyQuizzes((quizzes) => quizzes.filter((quiz) => quiz.id !== quizId));
        } catch (err) {
            setDeleteError((err as Error).message);
        } finally {
            setDeletingQuizId(null);
        }
    }

    if (loading) return <p className="muted">Lade deine Quizze...</p>;
    if (error) return <p role="alert">{error}</p>;

    return isLoggedIn ? (
        <section>
            <h2>Meine Quizze</h2>
            {deleteError && <p role="alert">{deleteError}</p>}
            {myQuizzes.length === 0 ? (
                <div role="status">
                    <p className="muted">Noch keine Quizze vorhanden.</p>
                    <Link prefetch={false} className={styles.createLink} href="/create/Quiz">
                        Erstes Quiz erstellen
                    </Link>
                </div>
            ) : (
                myQuizzes.map((quiz) => (
                    <article className={`card ${styles.quizCard} ${styles.ownCard}`} key={quiz.id}>
                        <Link prefetch={false} className={styles.link} href={`/quiz/${quiz.id}`}>
                            <h3>{quiz.name}</h3>
                            {quiz.description && <p>{quiz.description}</p>}
                            <span>{quiz.questionCount} Fragen</span>
                            <span className={styles.action}>Quiz starten →</span>
                        </Link>
                        <button
                            className={`btn-danger ${styles.deleteButton}`}
                            type="button"
                            onClick={() => void deleteQuiz(quiz.id)}
                            disabled={deletingQuizId !== null}
                        >
                            {deletingQuizId === quiz.id ? "Wird gelöscht..." : "Quiz löschen"}
                        </button>
                    </article>
                ))
            )}
        </section>
    ) : (
        <p><Link prefetch={false} href="/login">Einloggen</Link>, um deine Quizze zu sehen.</p>
    );
}