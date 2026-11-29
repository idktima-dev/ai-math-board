import { useEffect, useRef, useState } from "react";
import type { ChangeEvent } from "react";
import type { User } from "@supabase/supabase-js";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import { BlockMath, InlineMath } from "react-katex";
import "katex/dist/katex.min.css";
import { useAuth } from "./auth/useAuth";
import { getMathBoardBackPath, navigate } from "./auth/authNavigation";
import AuthLoadingScreen from "./components/AuthLoadingScreen";
import MathBoard from "./components/MathBoard";
import ProtectedRoute from "./components/ProtectedRoute";
import SolutionReview from "./components/SolutionReview";
import TeacherRoute from "./components/TeacherRoute";
import RoleRoute from "./components/RoleRoute";
import AuthCallback from "./pages/AuthCallback";
import DashboardPage from "./pages/DashboardPage";
import LoginPage from "./pages/LoginPage";
import StudentsPage from "./pages/StudentsPage";
import StudentTasksPage from "./pages/StudentTasksPage";
import TasksPage from "./pages/TasksPage";
import { getTaskImage } from "./services/taskProvider";
import {
  buildCheckSolutionRequest,
  buildStructuredTaskSolutionRequest,
  buildUploadedStructuredTaskRequest,
  buildUploadedSolutionRequest,
} from "./services/solutionBoard";
import { checkSolution } from "./services/solutionChecker";
import { getTeacherTask, type TaskContent } from "./services/tasks";
import { getAssignedStudentTask } from "./services/studentTasks";
import { translate, type UiLanguage } from "./i18n";
import type {
  CheckSolutionResponse,
  CommentLanguage,
} from "./types/solutionChecker";
import "./App.css";

type TaskImageState =
  | { status: "loading" }
  | { status: "loaded"; blob: Blob; url: string }
  | { status: "structured"; title: string; content: TaskContent }
  | { status: "error" };

type UploadedSolution = { blob: Blob; url: string; name: string };

const LANGUAGE_OPTIONS: Array<{ value: UiLanguage; label: string }> = [
  { value: "ru", label: "Русский" },
  { value: "en", label: "English" },
  { value: "uk", label: "Українська" },
  { value: "de", label: "Deutsch" },
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function StructuredTaskDisplay({
  title,
  content,
}: {
  title: string;
  content: TaskContent;
}) {
  const elements = content.content;
  return (
    <article className="structured-task">
      <h3>{title}</h3>
      {Array.isArray(elements) ? (
        elements.map((element, index) => {
          if (!isRecord(element)) {
            return (
              <p className="unsupported-task-element" key={`unknown-${index}`}>
                Этот элемент задачи пока не поддерживается.
              </p>
            );
          }
          if (element.type === "text" && typeof element.value === "string") {
            return <p className="structured-task-text" key={`text-${index}`}>{element.value}</p>;
          }
          if (element.type === "math" && typeof element.latex === "string") {
            const mathKey = `math-${index}`;
            const latex = element.latex;
            return element.display === true ? (
              <div className="structured-task-math" key={mathKey}>
                <BlockMath
                  math={latex}
                  renderError={() => <code className="formula-fallback">{latex}</code>}
                />
              </div>
            ) : (
              <span className="structured-task-inline-math" key={mathKey}>
                <InlineMath
                  math={latex}
                  renderError={() => <code className="formula-fallback">{latex}</code>}
                />
              </span>
            );
          }
          return (
            <p className="unsupported-task-element" key={`unsupported-${index}`}>
              Этот элемент задачи пока не поддерживается.
            </p>
          );
        })
      ) : (
        <p className="unsupported-task-element" role="status">
          Содержимое задачи не удалось отобразить.
        </p>
      )}
    </article>
  );
}

function MathBoardPage({
  user,
  selectedTaskId,
  taskSource,
}: {
  user: User;
  selectedTaskId: string | null;
  taskSource: "teacher" | "student";
}) {
  const [taskImage, setTaskImage] = useState<TaskImageState>({
    status: "loading",
  });
  const [retryCount, setRetryCount] = useState(0);
  const [response, setResponse] = useState<CheckSolutionResponse | null>(null);
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [uiLanguage, setUiLanguage] = useState<UiLanguage>("ru");
  const [commentLanguage, setCommentLanguage] =
    useState<CommentLanguage>("ru");
  const [uploadedSolution, setUploadedSolution] =
    useState<UploadedSolution | null>(null);
  const [boardApi, setBoardApi] = useState<ExcalidrawImperativeAPI | null>(null);
  const requestController = useRef<AbortController | null>(null);
  const mounted = useRef(true);
  const strings = translate(uiLanguage);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      requestController.current?.abort();
    };
  }, []);

  useEffect(() => {
    let active = true;
    let loadedUrl: string | null = null;
    async function loadTask() {
      try {
        if (selectedTaskId) {
          const task = taskSource === "student"
            ? await getAssignedStudentTask(user.id, selectedTaskId)
            : await getTeacherTask(user.id, selectedTaskId);
          if (active) {
            setTaskImage({
              status: "structured",
              title: task.title,
              content: task.content,
            });
          }
          return;
        }
        const blob = await getTaskImage();
        loadedUrl = URL.createObjectURL(blob);
        if (active) setTaskImage({ status: "loaded", blob, url: loadedUrl });
        else URL.revokeObjectURL(loadedUrl);
      } catch {
        if (active) setTaskImage({ status: "error" });
      }
    }

    void loadTask();
    return () => {
      active = false;
      if (loadedUrl) URL.revokeObjectURL(loadedUrl);
    };
  }, [retryCount, selectedTaskId, taskSource, user.id]);

  useEffect(() => {
    return () => {
      if (uploadedSolution) URL.revokeObjectURL(uploadedSolution.url);
    };
  }, [uploadedSolution]);

  async function handleCheck(language = commentLanguage) {
    if (
      (taskImage.status !== "loaded" && taskImage.status !== "structured") ||
      !boardApi ||
      isSubmitting
    ) return;
    if (
      !uploadedSolution &&
      boardApi.getSceneElements().length === 0
    ) {
      setError(strings.emptyBoard);
      return;
    }

    const controller = new AbortController();
    requestController.current?.abort();
    requestController.current = controller;
    const timeoutId = window.setTimeout(() => controller.abort(), 60_000);
    setCommentLanguage(language);
    setError("");
    setIsSubmitting(true);

    try {
      const request =
        taskImage.status === "structured"
          ? uploadedSolution
            ? await buildUploadedStructuredTaskRequest(
                uploadedSolution.blob,
                taskImage.content,
                language,
              )
            : await buildStructuredTaskSolutionRequest(
                taskImage.content,
                boardApi,
                language,
              )
          : uploadedSolution
            ? await buildUploadedSolutionRequest(
                taskImage.blob,
                uploadedSolution.blob,
                language,
              )
            : await buildCheckSolutionRequest(
                taskImage.blob,
                boardApi,
                language,
              );
      const result = await checkSolution(request, controller.signal);
      if (!mounted.current || controller.signal.aborted) return;
      setResponse(result);
    } catch {
      if (!mounted.current) return;
      setError(strings.genericError);
    } finally {
      window.clearTimeout(timeoutId);
      if (requestController.current === controller) {
        requestController.current = null;
      }
      if (mounted.current) setIsSubmitting(false);
    }
  }

  async function handleUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      setError(strings.errorUploadType);
      return;
    }

    try {
      const bitmap = await createImageBitmap(file);
      const dimensionsAreValid =
        bitmap.width > 0 && bitmap.height > 0 &&
        bitmap.width <= 8_192 && bitmap.height <= 8_192 &&
        bitmap.width * bitmap.height <= 40_000_000;
      bitmap.close();
      if (!dimensionsAreValid) {
        setError(strings.invalidUpload);
        return;
      }
      setUploadedSolution({
        blob: file,
        url: URL.createObjectURL(file),
        name: file.name,
      });
      setError("");
    } catch {
      setError(strings.invalidUpload);
    }
  }

  function removeUploadedSolution() {
    setUploadedSolution(null);
    setError("");
  }

  function startAnotherCheck() {
    setResponse(null);
    setError("");
    setUploadedSolution(null);
  }

  function handleBoardChange(elements: readonly ExcalidrawElement[]) {
    if (error === strings.emptyBoard && elements.length > 0) {
      setError("");
    }
  }

  return (
    <main className="app">
      <header className="app-header">
        <div>
          <button
            className="page-back-button"
            type="button"
            onClick={() =>
              navigate(getMathBoardBackPath(window.location.search))
            }
          >
            <span aria-hidden="true">←</span> Назад
          </button>
          <h1>{strings.title}</h1>
          <p>{strings.subtitle}</p>
        </div>
        <label className="language-control">
          {strings.chooseUiLanguage}
          <select
            value={uiLanguage}
            onChange={(event) =>
              setUiLanguage(event.target.value as UiLanguage)
            }
          >
            {LANGUAGE_OPTIONS.map((language) => (
              <option key={language.value} value={language.value}>
                {language.label}
              </option>
            ))}
          </select>
        </label>
      </header>

      <section className="task-section">
        <div className="section-heading">
          <div>
            <h2>{strings.task}</h2>
            <p>
              {taskImage.status === "loaded" || taskImage.status === "structured"
                ? strings.taskLoaded
                : strings.taskLoading}
            </p>
          </div>
        </div>
        <div
          className="task-image-container"
          aria-busy={taskImage.status === "loading"}
        >
          {taskImage.status === "loaded" ? (
            <img className="task-image" src={taskImage.url} alt={strings.taskAlt} />
          ) : taskImage.status === "structured" ? (
            <StructuredTaskDisplay
              title={taskImage.title}
              content={taskImage.content}
            />
          ) : taskImage.status === "loading" ? (
            <div className="task-load-message" role="status">
              {strings.taskLoadingStatus}
            </div>
          ) : (
            <div className="task-load-error" role="alert">
              <p>{strings.genericError}</p>
              <button
                className="retry-button"
                onClick={() => {
                  setTaskImage({ status: "loading" });
                  setRetryCount((count) => count + 1);
                }}
              >
                {strings.retryLoad}
              </button>
            </div>
          )}
        </div>
      </section>

      <section className="board-section">
        <div className="section-heading">
          <div>
            <h2>{strings.solution}</h2>
            <p>{strings.solutionHint}</p>
          </div>
        </div>
        <div className="upload-controls">
          <label className="secondary-button upload-button">
            {strings.upload}
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={(event) => void handleUpload(event)}
              disabled={isSubmitting}
            />
          </label>
          <span className="upload-help">{strings.uploadHelp}</span>
          {uploadedSolution && (
            <button
              className="secondary-button"
              type="button"
              onClick={removeUploadedSolution}
              disabled={isSubmitting}
            >
              {strings.removeUpload}
            </button>
          )}
        </div>
        {uploadedSolution && (
          <div className="uploaded-solution-preview">
            <img src={uploadedSolution.url} alt={strings.uploadedAlt} />
            <span>{uploadedSolution.name}</span>
          </div>
        )}
        <div className="board-container">
          <MathBoard onReady={setBoardApi} onChange={handleBoardChange} />
        </div>
      </section>

      <footer className="submit-section">
        <div className="status" role="status" aria-live="polite">
          {error}
        </div>
        <label className="language-control feedback-language-control">
          {strings.chooseCommentLanguage}
          <select
            value={commentLanguage}
            onChange={(event) =>
              setCommentLanguage(event.target.value as CommentLanguage)
            }
            disabled={isSubmitting}
          >
            {LANGUAGE_OPTIONS.map((language) => (
              <option key={language.value} value={language.value}>
                {language.label}
              </option>
            ))}
          </select>
          <small>{strings.localizedFeedback}</small>
        </label>
        <button
          className="submit-button"
          onClick={() => void handleCheck()}
          disabled={
            (taskImage.status !== "loaded" &&
              taskImage.status !== "structured") ||
            !boardApi ||
            isSubmitting
          }
        >
          {isSubmitting ? strings.checking : strings.check}
        </button>
      </footer>

      {response && (
        <SolutionReview
          response={response}
          uiLanguage={uiLanguage}
          commentLanguage={commentLanguage}
          isSubmitting={isSubmitting}
          onFeedbackLanguageChange={(language) => void handleCheck(language)}
          onStartAnother={startAnotherCheck}
        />
      )}
    </main>
  );
}

function App() {
  const { user, isLoading } = useAuth();
  const path = window.location.pathname;

  useEffect(() => {
    if (path === "/" && !isLoading) {
      navigate(user ? "/dashboard" : "/login");
    } else if (
      path !== "/" &&
      path !== "/login" &&
      path !== "/auth/callback" &&
      path !== "/dashboard" &&
      path !== "/mathboard" &&
      path !== "/students" &&
      path !== "/tasks" &&
      !isLoading
    ) {
      navigate(user ? "/dashboard" : "/login");
    }
  }, [isLoading, path, user]);

  if (path === "/" || (path !== "/login" && path !== "/auth/callback" &&
    path !== "/dashboard" && path !== "/mathboard" && path !== "/students" &&
    path !== "/tasks")) {
    return <AuthLoadingScreen />;
  }
  if (path === "/login") {
    return isLoading || user ? <AuthLoadingScreen /> : <LoginPage />;
  }
  if (path === "/auth/callback") return <AuthCallback />;
  if (path === "/dashboard") {
    return (
      <ProtectedRoute>
        {user && <DashboardPage user={user} />}
      </ProtectedRoute>
    );
  }
  if (path === "/students") {
    return (
      <ProtectedRoute>
        {user && (
          <TeacherRoute>
            <StudentsPage user={user} />
          </TeacherRoute>
        )}
      </ProtectedRoute>
    );
  }
  if (path === "/tasks") {
    return (
      <ProtectedRoute>
        {user && (
          <RoleRoute>
            {(role) =>
              role === "teacher"
                ? <TasksPage user={user} />
                : <StudentTasksPage user={user} />}
          </RoleRoute>
        )}
      </ProtectedRoute>
    );
  }
  const selectedTaskId = new URLSearchParams(window.location.search).get("taskId");
  const taskSource = new URLSearchParams(window.location.search).get("from") ===
      "student-tasks"
    ? "student"
    : "teacher";
  return (
    <ProtectedRoute>
      {user && (
        selectedTaskId ? (
          taskSource === "student"
            ? (
              <RoleRoute allowedRole="student">
                <MathBoardPage
                  user={user}
                  selectedTaskId={selectedTaskId}
                  taskSource={taskSource}
                />
              </RoleRoute>
            )
            : (
              <TeacherRoute>
                <MathBoardPage
                  user={user}
                  selectedTaskId={selectedTaskId}
                  taskSource={taskSource}
                />
              </TeacherRoute>
            )
        ) : (
          <MathBoardPage
            user={user}
            selectedTaskId={null}
            taskSource="teacher"
          />
        )
      )}
    </ProtectedRoute>
  );
}

export default App;
