import { useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { navigate } from "../auth/authNavigation";
import { authStrings } from "../auth/strings";
import {
  listAssignedStudentTasks,
  type StudentTask,
} from "../services/studentTasks";
import "./Auth.css";

type StudentTasksState =
  | { status: "loading" }
  | { status: "loaded"; tasks: StudentTask[] }
  | { status: "error"; message: string };

const strings = authStrings();

function StudentTasksPage({ user }: { user: User }) {
  const [state, setState] = useState<StudentTasksState>({ status: "loading" });

  useEffect(() => {
    let active = true;
    async function loadTasks() {
      try {
        const tasks = await listAssignedStudentTasks(user.id);
        if (active) setState({ status: "loaded", tasks });
      } catch (error) {
        if (!active) return;
        setState({
          status: "error",
          message: error instanceof Error
            ? error.message
            : "Не удалось загрузить назначенные задачи.",
        });
      }
    }

    void loadTasks();
    return () => {
      active = false;
    };
  }, [user.id]);

  return (
    <main className="auth-page dashboard-page">
      <section
        className="dashboard-card tasks-card"
        aria-labelledby="student-tasks-title"
      >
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
            <p className="auth-eyebrow">Панель ученика</p>
            <h1 id="student-tasks-title">Мои задачи</h1>
          </div>
        </div>

        {state.status === "loading" && (
          <div className="students-message" role="status" aria-live="polite">
            <span className="auth-spinner" aria-hidden="true" />
            <span>Загружаем назначенные задачи…</span>
          </div>
        )}
        {state.status === "error" && (
          <p className="auth-error" role="alert">
            Не удалось загрузить задачи: {state.message}
          </p>
        )}
        {state.status === "loaded" &&
          (state.tasks.length === 0
            ? (
              <p className="students-empty" role="status">
                Вам пока не назначили задачи.
              </p>
            )
            : (
              <ul className="teacher-tasks-list">
                {state.tasks.map((task) => (
                  <li className="teacher-task-row" key={task.id}>
                    <button
                      className="teacher-task-open"
                      type="button"
                      onClick={() =>
                        navigate(
                          `/mathboard?${new URLSearchParams({
                            taskId: task.id,
                            from: "student-tasks",
                          }).toString()}`,
                        )}
                    >
                      <span>{task.title}</span>
                      <small>Открыть задачу</small>
                    </button>
                  </li>
                ))}
              </ul>
            ))}
      </section>
    </main>
  );
}

export default StudentTasksPage;
