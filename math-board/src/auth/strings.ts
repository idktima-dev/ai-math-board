const AUTH_STRINGS = {
  ru: {
    appName: "Math AI Solver",
    checkingSession: "Проверяем сессию…",
    sessionError: "Не удалось проверить сессию.",
    signInHeading: "Решайте задачи с уверенностью",
    signInDescription:
      "Войдите, чтобы открыть математическую доску и проверить своё решение.",
    continueWithGoogle: "Продолжить с Google",
    startingGoogleSignIn: "Переходим к Google…",
    googleSignInFailed: "Не удалось начать вход через Google.",
    googleSecurityNote: "Безопасный вход через ваш аккаунт Google",
    oauthFailedHeading: "Не удалось войти",
    oauthError: "Ошибка Google OAuth",
    sessionAfterSignInFailed:
      "Не удалось получить сессию после входа. Попробуйте ещё раз.",
    backToSignIn: "Вернуться ко входу",
    signOut: "Выйти",
    signingOut: "Выходим…",
    signOutFailed: "Не удалось выйти из аккаунта.",
    account: "Ваш аккаунт",
    welcome: "Добро пожаловать!",
    welcomeNamed: (name: string) => `Добро пожаловать, ${name}!`,
    emailMissing: "Электронная почта не указана",
    name: "Имя",
    nameMissing: "Не указано",
    email: "Электронная почта",
    emailNotProvided: "Не указана",
    role: "Роль",
    roleLoading: "Загружается…",
    roleUnavailable: "Не удалось загрузить",
    student: "Ученик",
    teacher: "Преподаватель",
    unknownRole: "Не указана",
    profileMissing:
      "Профиль не найден. Обратитесь к администратору, если это сообщение не исчезнет.",
    profileLoadFailed: "Не удалось загрузить профиль",
    malformedProfile: "Профиль имеет неизвестный формат.",
    tasks: "К задачам",
  },
} as const;

export type AuthLanguage = keyof typeof AUTH_STRINGS;

export function authStrings(language: AuthLanguage = "ru") {
  return AUTH_STRINGS[language];
}
