import { useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import type { User } from "@supabase/supabase-js";
import { navigate } from "../auth/authNavigation";
import { authStrings } from "../auth/strings";
import {
  createTeacherTask,
  deleteTeacherTask,
  listTeacherTasks,
  parseTaskContentJson,
  type TeacherTask,
} from "../services/tasks";
import "./Auth.css";

type TasksState =
  | { status: "loading" }
  | { status: "loaded"; tasks: TeacherTask[] }
  | { status: "error"; message: string };

const strings = authStrings();
const SAMPLE_JSON = `{
  "type": "math_task",
  "version": 1,
  "title": "Квадратные уравнения",
  "content": [
    {
      "type": "text",
      "value": "Решите следующее уравнение:"
    },
    {
      "type": "math",
      "latex": "x^2 - 5x + 6 = 0",
      "display": true
    },
    {
      "type": "text",
      "value": "Запишите все корни."
    }
  ],
  "assets": [],
  "metadata": {
    "difficulty": "medium",
    "subject": "algebra"
  }
}`;

function TasksPage({ user }: { user: User }) {
  const [tasksState, setTasksState] = useState<TasksState>({ status: "loading" });
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [contentJson, setContentJson] = useState("");
  const [formError, setFormError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [deletingTaskId, setDeletingTaskId] = useState<string | null>(null);
  const deletionInProgress = useRef(false);

  const loadTasks = useCallback(async () => {
    setTasksState({ status: "loading" });
    try {
      const tasks = await listTeacherTasks(user.id);
      setTasksState({ status: "loaded", tasks });
    } catch (error) {
      setTasksState({
        status: "error",
        message:
          error instanceof Error
            ? error.message
            : "Не удалось загрузить список задач.",
      });
    }
  }, [user.id]);

  useEffect(() => {
    let active = true;
    async function fetchTasks() {
      try {
        const tasks = await listTeacherTasks(user.id);
        if (active) setTasksState({ status: "loaded", tasks });
      } catch (error) {
        if (!active) return;
        setTasksState({
          status: "error",
          message:
            error instanceof Error
              ? error.message
              : "Не удалось загрузить список задач.",
        });
      }
    }
    void fetchTasks();
    return () => {
      active = false;
    };
  }, [user.id]);

  function closeForm() {
    if (isSaving) return;
    setIsFormOpen(false);
    setTitle("");
    setContentJson("");
    setFormError("");
  }

  async function handleCreateTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError("");
    setIsSaving(true);
    try {
      const content = parseTaskContentJson(contentJson);
      await createTeacherTask(user.id, title, content);
      setIsFormOpen(false);
      setTitle("");
      setContentJson("");
      await loadTasks();
    } catch (error) {
      setFormError(
        error instanceof Error
          ? error.message
          : "Не удалось создать задачу. Попробуйте ещё раз.",
      );
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDeleteTask(task: TeacherTask) {
    if (
      deletionInProgress.current ||
      !window.confirm(`Удалить задачу «${task.title}»?`)
    ) {
      return;
    }
    deletionInProgress.current = true;
    setDeletingTaskId(task.id);
    setFormError("");
    try {
      await deleteTeacherTask(user.id, task.id);
      await loadTasks();
    } catch (error) {
      setFormError(
        error instanceof Error
          ? error.message
          : "Не удалось удалить задачу. Попробуйте ещё раз.",
      );
    } finally {
      deletionInProgress.current = false;
      setDeletingTaskId(null);
    }
  }

  function openTask(task: TeacherTask) {
    const params = new URLSearchParams({
      taskId: task.id,
      from: "tasks",
    });
    navigate(`/mathboard?${params.toString()}`);
  }

  return (
    <main className="auth-page dashboard-page">
      <section className="dashboard-card tasks-card" aria-labelledby="tasks-title">
        <header className="dashboard-header">
          <div className="auth-brand">
            <span className="auth-brand-mark" aria-hidden="true">∑</span>
            <span>{strings.appName}</span>
          </div>
          <button
            className="page-back-button"
            type="button"
            onClick={() => navigate("/dashboard")}
          >
            <span aria-hidden="true">←</span> Назад
          </button>
        </header>

        <div className="tasks-heading">
          <div>
            <p className="auth-eyebrow">Панель преподавателя</p>
            <h1 id="tasks-title">Мои задачи</h1>
          </div>
          <button
            className="dashboard-primary-button create-task-button"
            type="button"
            onClick={() => {
              setFormError("");
              setIsFormOpen(true);
            }}
          >
            Создать задачу
          </button>
        </div>

        {formError && !isFormOpen && (
          <p className="auth-error" role="alert">{formError}</p>
        )}

        {isFormOpen && (
          <form className="task-form" onSubmit={(event) => void handleCreateTask(event)}>
            <div className="task-form-heading">
              <h2>Новая задача</h2>
              <button
                className="task-form-close"
                type="button"
                onClick={closeForm}
                disabled={isSaving}
                aria-label="Закрыть форму"
              >
                ×
              </button>
            </div>
            <label className="task-field">
              Название задачи
              <input
                type="text"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                maxLength={200}
                required
                disabled={isSaving}
                placeholder="Например, Квадратные уравнения"
              />
            </label>
            <label className="task-field">
              JSON задачи
              <textarea
                value={contentJson}
                onChange={(event) => setContentJson(event.target.value)}
                required
                disabled={isSaving}
                rows={16}
                spellCheck={false}
                placeholder={SAMPLE_JSON}
              />
            </label>
            {formError && <p className="auth-error" role="alert">{formError}</p>}
            <div className="task-form-actions">
              <button
                className="secondary-button task-cancel-button"
                type="button"
                onClick={closeForm}
                disabled={isSaving}
              >
                Отмена
              </button>
              <button
                className="dashboard-primary-button task-submit-button"
                type="submit"
                disabled={isSaving}
              >
                {isSaving ? "Сохраняем…" : "Сохранить задачу"}
              </button>
            </div>
          </form>
        )}

        {tasksState.status === "loading" && (
          <div className="students-message" role="status" aria-live="polite">
            <span className="auth-spinner" aria-hidden="true" />
            <span>Загружаем задачи…</span>
          </div>
        )}
        {tasksState.status === "error" && (
          <div className="tasks-error-state">
            <p className="auth-error" role="alert">
              Не удалось загрузить задачи: {tasksState.message}
            </p>
            <button className="secondary-button" type="button" onClick={() => void loadTasks()}>
              Повторить
            </button>
          </div>
        )}
        {tasksState.status === "loaded" &&
          (tasksState.tasks.length === 0 ? (
            <p className="students-empty" role="status">
              У вас пока нет задач. Создайте первую задачу, чтобы начать.
            </p>
          ) : (
            <ul className="teacher-tasks-list">
              {tasksState.tasks.map((task) => (
                <li className="teacher-task-row" key={task.id}>
                  <button
                    className="teacher-task-open"
                    type="button"
                    onClick={() => openTask(task)}
                  >
                    <span>{task.title}</span>
                    <small>
                      {new Date(task.created_at).toLocaleDateString("ru-RU")}
                    </small>
                  </button>
                  <button
                    className="task-delete-button"
                    type="button"
                    onClick={() => void handleDeleteTask(task)}
                    disabled={deletingTaskId !== null}
                    aria-label={`Удалить задачу ${task.title}`}
                  >
                    {deletingTaskId === task.id ? "Удаляем…" : "Удалить"}
                  </button>
                </li>
              ))}
            </ul>
          ))}
      </section>
    </main>
  );
}

export default TasksPage;
