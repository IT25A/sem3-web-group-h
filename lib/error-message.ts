/** German texts for the English error messages of the API and better-auth. */
const messages: Record<string, string> = {
    "Invalid email or password": "E-Mail oder Passwort ist falsch.",
    "Invalid password": "Das Passwort ist falsch.",
    "Invalid email": "Die E-Mail-Adresse ist ungültig.",
    "User already exists": "Für diese E-Mail gibt es bereits ein Konto.",
    "User already exists. Use another email.": "Für diese E-Mail gibt es bereits ein Konto.",
    "Password too short": "Das Passwort ist zu kurz.",
    "Password too long": "Das Passwort ist zu lang.",
    "Email is the same": "Das ist bereits deine E-Mail-Adresse.",
    "Too many requests. Please try again later.": "Zu viele Versuche. Bitte warte kurz.",
    "not logged in": "Du bist nicht angemeldet.",
    "not your quiz": "Dieses Quiz gehört dir nicht.",
    "quiz not found": "Das Quiz wurde nicht gefunden.",
    "quiz has no questions": "Das Quiz hat keine Fragen.",
    "attempt not found or expired": "Der Versuch wurde nicht gefunden oder ist abgelaufen.",
    "attempt is finished": "Der Versuch ist bereits abgeschlossen.",
    "attempt is not finished": "Der Versuch ist noch nicht abgeschlossen.",
    "not the current question": "Das ist nicht die aktuelle Frage.",
};

/** Translates an error message. Unknown messages are replaced by the German fallback text. */
export function errorMessage(message: unknown, fallback: string): string {
    return (typeof message === "string" && messages[message]) || fallback;
}
