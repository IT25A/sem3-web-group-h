"use client";

import { errorMessage } from "@/lib/error-message";
import { Suspense, useEffect, useLayoutEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import type {
    Attempt,
    CurrentQuestion,
    LeaderboardEntry,
    SubmitAnswerResult,
} from "@/server/types";
import styles from "./quiz.module.css";

type AnswerFeedback = SubmitAnswerResult & {
    selectedAnswerId: number;
};

/** Sets the Suspense boundary because quiz_id is only known at runtime. */
export default function QuizPage() {
    return (
        <Suspense fallback={<p>Quiz wird geladen...</p>}>
            <Quiz />
        </Suspense>
    );
}

/**
 * Runs the attempt, which is stored on the server, and shows the personal result
 * and the leaderboard of the quiz at the end.
 */
function Quiz() {
    const { quiz_id } = useParams<{ quiz_id: string }>();
    const router = useRouter();
    const [attempt, setAttempt] = useState<Attempt | null>(null);
    const [question, setQuestion] = useState<CurrentQuestion | null>(null);
    const [selectedAnswerId, setSelectedAnswerId] = useState<number | null>(null);
    const [feedback, setFeedback] = useState<AnswerFeedback | null>(null);
    const [phase, setPhase] = useState<"loading" | "question" | "feedback" | "result" | "error">("loading");
    const [error, setError] = useState<string | null>(null);
    const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
    const [leaderboardLoading, setLeaderboardLoading] = useState(false);
    const [leaderboardError, setLeaderboardError] = useState<string | null>(null);
    const [sharing, setSharing] = useState<"asking" | "shared" | "not-shared">("asking");

    // Next.js only hides the page when the user leaves it and keeps the state (cacheComponents).
    // Without a reset the next attempt would start with the selection and result of the last one.
    useLayoutEffect(() => {
        return () => {
            setAttempt(null);
            setQuestion(null);
            setSelectedAnswerId(null);
            setFeedback(null);
            setPhase("loading");
            setError(null);
            setLeaderboard([]);
            setLeaderboardLoading(false);
            setLeaderboardError(null);
            setSharing("asking");
        };
    }, [quiz_id]);

    useEffect(() => {
        let cancelled = false;

        /** Starts an attempt or continues the running one and loads the current question. */
        async function startQuiz() {
            try {
                const response = await fetch(`/backend/quizzes/${quiz_id}/attempts`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({}),
                });
                if (!response.ok) {
                    throw new Error(await getErrorMessage(response, "Der Versuch konnte nicht gestartet werden."));
                }

                const startedAttempt: Attempt = await response.json();
                const questionResponse = await fetch(`/backend/attempts/${startedAttempt.id}/question`);
                if (!questionResponse.ok) {
                    throw new Error(await getErrorMessage(questionResponse, "Die Frage konnte nicht geladen werden."));
                }

                const currentQuestion: CurrentQuestion = await questionResponse.json();
                if (!cancelled) {
                    setAttempt(startedAttempt);
                    setQuestion(currentQuestion);
                    setPhase("question");
                }
            } catch (err) {
                if (!cancelled) {
                    setError((err as Error).message);
                    setPhase("error");
                }
            }
        }

        void startQuiz();
        return () => { cancelled = true; };
    }, [quiz_id]);

    useEffect(() => {
        if (phase !== "result") return;
        let cancelled = false;

        /** Loads the leaderboard of the quiz, and again after the result was shared. */
        async function loadLeaderboard() {
            setLeaderboardLoading(true);
            setLeaderboardError(null);
            try {
                const response = await fetch(`/backend/quizzes/${quiz_id}/leaderboard`);
                if (!response.ok) {
                    throw new Error(await getErrorMessage(response, "Die Rangliste konnte nicht geladen werden."));
                }
                const entries: LeaderboardEntry[] = await response.json();
                if (!cancelled) setLeaderboard(entries);
            } catch (err) {
                if (!cancelled) setLeaderboardError((err as Error).message);
            } finally {
                if (!cancelled) setLeaderboardLoading(false);
            }
        }

        void loadLeaderboard();
        return () => { cancelled = true; };
    }, [phase, quiz_id, sharing]);

    /** Sends the selected answer and shows if it was right. */
    async function confirmAnswer() {
        if (!attempt || !question || selectedAnswerId === null || phase !== "question") return;

        try {
            const response = await fetch(`/backend/attempts/${attempt.id}/answers`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ questionId: question.id, answerId: selectedAnswerId }),
            });
            if (!response.ok) {
                throw new Error(await getErrorMessage(response, "Die Antwort konnte nicht gespeichert werden."));
            }

            const result: SubmitAnswerResult = await response.json();
            setFeedback({ ...result, selectedAnswerId });
            setAttempt((previous) => previous ? { ...previous, score: result.score } : previous);
            setPhase("feedback");
        } catch (err) {
            setError((err as Error).message);
            setPhase("error");
        }
    }

    /** Loads the next question, or shows the result after the last one. */
    async function continueQuiz() {
        if (!attempt || !feedback) return;
        if (feedback.finished) {
            setPhase("result");
            return;
        }

        setPhase("loading");
        setSelectedAnswerId(null);
        setFeedback(null);
        try {
            const response = await fetch(`/backend/attempts/${attempt.id}/question`);
            if (!response.ok) {
                throw new Error(await getErrorMessage(response, "Die nächste Frage konnte nicht geladen werden."));
            }
            const nextQuestion: CurrentQuestion = await response.json();
            setQuestion(nextQuestion);
            setPhase("question");
        } catch (err) {
            setError((err as Error).message);
            setPhase("error");
        }
    }

    /** Publishes the result on the leaderboard. */
    async function shareResult() {
        if (!attempt || sharing !== "asking") return;
        try {
            const response = await fetch(`/backend/attempts/${attempt.id}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ isShared: true }),
            });
            if (!response.ok) {
                throw new Error(await getErrorMessage(response, "Dein Ergebnis konnte nicht geteilt werden."));
            }
            setSharing("shared");
        } catch (err) {
            setLeaderboardError((err as Error).message);
        }
    }

    if (phase === "loading") return <p>Quiz wird geladen...</p>;

    if (phase === "error") {
        return (
            <section>
                <h1>Quiz konnte nicht geladen werden</h1>
                <p role="alert">{error}</p>
                <button type="button" onClick={() => router.push("/")}>Zur Startseite</button>
            </section>
        );
    }

    if (phase === "result" && attempt) {
        const percentage = Math.round((attempt.score / attempt.totalQuestions) * 100);
        return (
            <section>
                <h1>Quiz abgeschlossen</h1>
                <p>Dein Ergebnis: {attempt.score} von {attempt.totalQuestions} richtig ({percentage} %)</p>

                {sharing === "asking" ? (
                    <div>
                        <p>Möchtest du dein Ergebnis in der Rangliste veröffentlichen? Andere Nutzer sehen dann deinen Namen und deine Trefferquote.</p>
                        <div className={`button-row ${styles.shareActions}`}>
                            <button type="button" className="btn-danger" onClick={() => void shareResult()}>Ja, Ergebnis teilen</button>
                            <button type="button" onClick={() => setSharing("not-shared")}>Nein, nicht teilen</button>
                        </div>
                    </div>
                ) : (
                    <p>{sharing === "shared" ? "Dein Ergebnis wurde in der Rangliste veröffentlicht." : "Dein Ergebnis wird nicht in der Rangliste angezeigt."}</p>
                )}

                <h2>Rangliste</h2>
                {leaderboardLoading && <p>Rangliste wird geladen...</p>}
                {leaderboardError && <p role="alert">{leaderboardError}</p>}
                {!leaderboardLoading && !leaderboardError && leaderboard.length === 0 && (
                    <p>Noch hat niemand ein Ergebnis für dieses Quiz geteilt.</p>
                )}
                {leaderboard.length > 0 && (
                    <div>
                        <div className={styles.podium} role="group" aria-label="Die drei besten Plätze">
                            {leaderboard.slice(0, 3).map((entry) => (
                                <div className={`${styles.place} ${styles[`place${entry.rank}`]}`} key={entry.userId}>
                                    <strong>{entry.userName}</strong>
                                    <span>{entry.percentage} %</span>
                                    <span className={styles.step}>{entry.rank}</span>
                                </div>
                            ))}
                        </div>
                        {leaderboard.length > 3 && (
                            <ol className={styles.ranking}>
                                {leaderboard.slice(3).map((entry) => (
                                    <li key={entry.userId} value={entry.rank}>
                                        <span className={styles.userName}>{entry.userName}</span>
                                        <strong>{entry.percentage} %</strong>
                                        <span className={`muted ${styles.score}`}>{entry.score} von {entry.totalQuestions}</span>
                                    </li>
                                ))}
                            </ol>
                        )}
                    </div>
                )}
                <button type="button" onClick={() => router.replace("/")}>Zur Startseite</button>
            </section>
        );
    }

    if (!question || !attempt) return null;

    if (phase === "feedback" && feedback) {
        const rightAnswer = question.answers.find((answer) => answer.id === feedback.rightAnswerId);
        return (
            <section className={`card ${styles.question}`}>
                <h1>Frage {question.number} von {question.total}</h1>
                <p className={styles.questionText}>{question.text}</p>
                <p role="status">{feedback.isRight ? "Richtig!" : "Leider falsch."}</p>
                {!feedback.isRight && rightAnswer && <p>Die richtige Antwort ist: {rightAnswer.text}</p>}
                <p>Zwischenstand: {feedback.score} von {question.total} richtig</p>
                <button type="button" onClick={() => void continueQuiz()}>
                    {feedback.finished ? "Auswertung anzeigen" : "Nächste Frage"}
                </button>
            </section>
        );
    }

    return (
        <section className={`card ${styles.question}`}>
            <h1>Frage {question.number} von {question.total}</h1>
            <p className={styles.questionText}>{question.text}</p>
            <form className={styles.answerForm} onSubmit={(event) => { event.preventDefault(); void confirmAnswer(); }}>
                <div className={styles.answers}>
                    {question.answers.map((answer) => (
                        <label className={`${styles.answer} ${selectedAnswerId === answer.id ? styles.isSelected : ""}`} key={answer.id}>
                            <input
                                type="radio"
                                name="answer"
                                value={answer.id}
                                checked={selectedAnswerId === answer.id}
                                onChange={() => setSelectedAnswerId(answer.id)}
                            />
                            <span>{answer.text}</span>
                        </label>
                    ))}
                </div>
                <button type="submit" disabled={selectedAnswerId === null}>Bestätigen</button>
            </form>
        </section>
    );
}

/** Reads the error message of the backend, or returns the fallback if there is none. */
async function getErrorMessage(response: Response, fallback: string): Promise<string> {
    try {
        const body: { error?: string; message?: string } = await response.json();
        return errorMessage(body.error ?? body.message, fallback);
    } catch {
        return fallback;
    }
}
