    "use client";

    import {errorMessage} from "@/lib/error-message";
    import {useState, type SubmitEvent, useEffect} from "react";
    import { useRouter } from "next/navigation";
    import type {CreateQuizInput, QuizDetail} from "@/server/types";
    import Link from "next/link";
    import styles from "./create-quiz.module.css";

    type AnswerDraft = { text: string; isRight: boolean };
    type QuestionDraft = { text: string; answers: AnswerDraft[] };

    /** Creates an empty question with two answers, the first one is marked as right. */
    const newQuestion = (): QuestionDraft => ({
        text: "",
        answers: [
            { text: "", isRight: true },
            { text: "", isRight: false },
        ],
    });

    /** Reads the error message of the backend, or returns a fallback text with the status. */
    async function getErrorMessage(response: Response): Promise<string> {
        try {
            const body: unknown = await response.json();
            if (typeof body === "object" && body !== null && "error" in body) {
                return errorMessage(body.error, `Das Quiz konnte nicht erstellt werden (Status: ${response.status}).`);
            }
        } catch {
            // The server may return an empty or non-JSON error response.
        }
        return `Das Quiz konnte nicht erstellt werden (Status: ${response.status}).`;
    }

    /** Form to create a quiz with its questions and answers. */
    export default function CreateQuizPage() {
        const router = useRouter();
        const [name, setName] = useState("");
        const [description, setDescription] = useState("");
        const [isPublic, setIsPublic] = useState(false);
        const [questions, setQuestions] = useState<QuestionDraft[]>([newQuestion()]);
        const [loading, setLoading] = useState(false);
        const [error, setError] = useState<string | null>(null);
        const [isLoggedIn, setIsLoggedIn] = useState(false);

        useEffect(() => {
            /** Checks if the user is logged in. The form is only shown in that case. */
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
                } catch (err) {
                    setError((err as Error).message);
                } finally {
                    setLoading(false);
                }
            }

            void fetchQuizzes();
        }, []);

        /** Changes single fields of a question. */
        function updateQuestion(index: number, update: Partial<QuestionDraft>) {
            setQuestions((current) => current.map((question, i) => i === index ? { ...question, ...update } : question));
        }

        /** Changes single fields of an answer. */
        function updateAnswer(questionIndex: number, answerIndex: number, update: Partial<AnswerDraft>) {
            setQuestions((current) => current.map((question, i) => {
                if (i !== questionIndex) return question;
                return { ...question, answers: question.answers.map((answer, j) => j === answerIndex ? { ...answer, ...update } : answer) };
            }));
        }

        /** Adds an empty answer to a question, up to 8 are possible. */
        function addAnswer(questionIndex: number) {
            setQuestions((current) => current.map((question, i) => i === questionIndex && question.answers.length < 8
                ? { ...question, answers: [...question.answers, { text: "", isRight: false }] }
                : question));
        }

        /** Removes an answer, at least 2 stay. If it was the right one, the first answer becomes right. */
        function removeAnswer(questionIndex: number, answerIndex: number) {
            setQuestions((current) => current.map((question, i) => {
                if (i !== questionIndex || question.answers.length <= 2) return question;
                const answers = question.answers.filter((_, j) => j !== answerIndex);
                if (!answers.some((answer) => answer.isRight)) answers[0] = { ...answers[0], isRight: true };
                return { ...question, answers };
            }));
        }

        /** Marks one answer as right and all others of the question as wrong. */
        function markRightAnswer(questionIndex: number, answerIndex: number) {
            setQuestions((current) => current.map((question, i) => i !== questionIndex ? question : {
                ...question,
                answers: question.answers.map((answer, j) => ({ ...answer, isRight: j === answerIndex })),
            }));
        }

        /** Checks the input, saves the quiz and then opens the quiz page. */
        async function submitQuiz(event: SubmitEvent<HTMLFormElement>) {
            event.preventDefault();
            setError(null);

            if (!name.trim()) {
                setError("Bitte gib deinem Quiz einen Namen.");
                return;
            }
            for (let i = 0; i < questions.length; i++) {
                const question = questions[i];
                if (!question.text.trim()) {
                    setError(`Bitte gib für Frage ${i + 1} einen Fragetext ein.`);
                    return;
                }
                if (question.answers.length < 2 || question.answers.length > 8 || question.answers.some((answer) => !answer.text.trim())) {
                    setError(`Frage ${i + 1} benötigt 2 bis 8 vollständig ausgefüllte Antworten.`);
                    return;
                }
                if (question.answers.filter((answer) => answer.isRight).length !== 1) {
                    setError(`Bitte markiere bei Frage ${i + 1} genau eine richtige Antwort.`);
                    return;
                }
            }

            const payload: CreateQuizInput = {
                name: name.trim(),
                description: description.trim() || null,
                isPublic,
                questions: questions.map((question) => ({
                    text: question.text.trim(),
                    answers: question.answers.map((answer) => ({ text: answer.text.trim(), isRight: answer.isRight })),
                })),
            };

            setLoading(true);
            try {
                const response = await fetch("/backend/quizzes", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(payload),
                });
                if (!response.ok) throw new Error(await getErrorMessage(response));
                const quiz: QuizDetail = await response.json();
                // Next.js keeps the state of the page after the user leaves it (cacheComponents)
                setName("");
                setDescription("");
                setIsPublic(false);
                setQuestions([newQuestion()]);
                router.push(`/quiz/${quiz.id}`);
            } catch (err) {
                setError((err as Error).message);
            } finally {
                setLoading(false);
            }
        }

        return isLoggedIn ? (
            <section>
                <h1>Quiz erstellen</h1>
                <form onSubmit={submitQuiz}>
                    <label htmlFor="quiz-name">Name des Quiz</label>
                    <input id="quiz-name" value={name} onChange={(event) => setName(event.target.value)} required maxLength={200} />

                    <label htmlFor="quiz-description">Beschreibung (optional)</label>
                    <textarea id="quiz-description" value={description} onChange={(event) => setDescription(event.target.value)} rows={3} />

                    <label className={`panel ${styles.toggle}`}>
                        <span>Öffentliches Quiz</span>
                        <input type="checkbox" role="switch" checked={isPublic} onChange={(event) => setIsPublic(event.target.checked)} />
                        <span className={styles.toggleTrack} aria-hidden="true" />
                    </label>
                    <h2>Fragen</h2>

                        {questions.map((question, questionIndex) => (
                            <section className={`card ${styles.question}`} key={questionIndex}>
                                <input
                                    className={styles.questionTitle}
                                    aria-label={`Fragetext für Frage ${questionIndex + 1}`}
                                    placeholder={`Frage ${questionIndex + 1}`}
                                    value={question.text}
                                    onChange={(event) => updateQuestion(questionIndex, { text: event.target.value })}
                                    required
                                />

                                {question.answers.map((answer, answerIndex) => (
                                    <div className={`panel ${styles.answer} ${answer.isRight ? styles.isRight : ""}`} key={answerIndex}>
                                        <input
                                            type="radio"
                                            name={`right-answer-${questionIndex}`}
                                            aria-label={`Antwort ${answerIndex + 1} ist richtig`}
                                            title="Als richtige Antwort markieren"
                                            checked={answer.isRight}
                                            onChange={() => markRightAnswer(questionIndex, answerIndex)}
                                        />
                                        <input
                                            aria-label={`Antwort ${answerIndex + 1}`}
                                            placeholder={`Antwort ${answerIndex + 1}`}
                                            value={answer.text}
                                            onChange={(event) => updateAnswer(questionIndex, answerIndex, { text: event.target.value })}
                                            required
                                        />
                                        <button
                                            className={styles.removeAnswer}
                                            type="button"
                                            aria-label={`Antwort ${answerIndex + 1} entfernen`}
                                            title="Antwort entfernen"
                                            onClick={() => removeAnswer(questionIndex, answerIndex)}
                                            disabled={question.answers.length <= 2}
                                        >
                                            ✕
                                        </button>
                                    </div>
                                ))}

                                <div className={`button-row ${styles.questionActions}`}>
                                    <button className="btn-quiet" type="button" onClick={() => addAnswer(questionIndex)} disabled={question.answers.length >= 8}>
                                        + Antwort hinzufügen
                                    </button>
                                    <button
                                        className="btn-danger"
                                        type="button"
                                        onClick={() => setQuestions((current) => current.filter((_, i) => i !== questionIndex))}
                                        disabled={questions.length <= 1}
                                    >
                                        Frage entfernen
                                    </button>
                                </div>
                            </section>
                        ))}

                    <div className={`button-row ${styles.formActions}`}>
                        <button className="btn-quiet" type="button" onClick={() => setQuestions((current) => [...current, newQuestion()])}>
                            + Frage hinzufügen
                        </button>

                        {error && <p role="alert">{error}</p>}
                        <button type="submit" disabled={loading}>
                            {loading ? "Quiz wird erstellt..." : "Quiz erstellen"}
                        </button>
                    </div>
                </form>
            </section>
        ) : (
            <p><Link prefetch={false} href="/login">Einloggen</Link>, um deine Quizze zu sehen.</p>
        );
    }