import { useCallback, useEffect, useRef, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { navigate } from "../auth/authNavigation";
import { authStrings } from "../auth/strings";
import {
  getTeacherStudents,
  type Student,
} from "../services/teacherStudents";
import {
  assignTeacherTaskToStudent,
  listTeacherStudentAssignments,
  removeTeacherStudentAssignment,
  searchAssignableTeacherTasks,
  type StudentTask,
  type StudentTaskAssignment,
} from "../services/studentTasks";
import "./Auth.css";

type StudentsState =
  | { status: "loading" }
  | { status: "loaded"; students: Student[] }
  | { status: "error"; message: string };

type AssignmentState =
  | { status: "loading" }
  | { status: "loaded"; assignments: StudentTaskAssignment[] }
  | { status: "error"; message: string };

type SuggestionsState =
  | { status: "idle" | "loading"; tasks: StudentTask[] }
  | { status: "loaded"; tasks: StudentTask[] }
  | { status: "error"; message: string };

const strings = authStrings();

function StudentsPage({ user }: { user: User }) {
  const [studentsState, setStudentsState] = useState<StudentsState>({
    status: "loading",
  });
  const studentId = new URLSearchParams(window.location.search).get("studentId");

  useEffect(() => {
    let active = true;
    async function loadStudents() {
      try {
        const students = await getTeacherStudents(user.id);
        if (active) setStudentsState({ status: "loaded", students });
      } catch (error) {
        if (!active) return;
        setStudentsState({
          status: "error",
          message: error instanceof Error
            ? error.message
            : "Не удалось загрузить список учеников.",
        });
      }
    }

    void loadStudents();
    return () => {
      active = false;
    };
  }, [user.id]);

  const selectedStudent = studentsState.status === "loaded" && studentId
    ? studentsState.students.find((student) => student.id === studentId) ?? null
    : null;

  return (
    <main className="auth-page dashboard-page">
      <section
        className="dashboard-card students-card"
        aria-labelledby="students-title"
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

        {studentId && selectedStudent
          ? (
            <StudentDetails
              teacherId={user.id}
              student={selectedStudent}
              onBack={() => navigate("/students")}
            />
          )
          : (
            <>
              <div className="students-heading">
                <p className="auth-eyebrow">Панель преподавателя</p>
                <h1 id="students-title">Ученики</h1>
                <p>Список учеников, связанных с вашим аккаунтом.</p>
              </div>

              {studentsState.status === "loading" && (
                <div className="students-message" role="status" aria-live="polite">
                  <span className="auth-spinner" aria-hidden="true" />
                  <span>Загружаем учеников…</span>
                </div>
              )}
              {studentsState.status === "error" && (
                <p className="auth-error" role="alert">
                  Не удалось загрузить список учеников: {studentsState.message}
                </p>
              )}
              {studentsState.status === "loaded" && studentId && !selectedStudent && (
                <p className="auth-error" role="alert">
                  Этот ученик не найден в вашем списке.
                </p>
              )}
              {studentsState.status === "loaded" && !studentId &&
                (studentsState.students.length === 0
                  ? (
                    <p className="students-empty" role="status">
                      Пока у вас нет учеников.
                    </p>
                  )
                  : (
                    <ul className="students-list">
                      {studentsState.students.map((student) => (
                        <li key={student.id}>
                          <button
                            className="student-row student-open"
                            type="button"
                            onClick={() =>
                              navigate(
                                `/students?${new URLSearchParams({
                                  studentId: student.id,
                                }).toString()}`,
                              )}
                          >
                            <span className="student-email">{student.email}</span>
                            <span aria-hidden="true" className="student-open-arrow">
                              →
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  ))}
            </>
          )}
      </section>
    </main>
  );
}

function StudentDetails({
  teacherId,
  student,
  onBack,
}: {
  teacherId: string;
  student: Student;
  onBack: () => void;
}) {
  const [assignmentState, setAssignmentState] = useState<AssignmentState>({
    status: "loading",
  });
  const [search, setSearch] = useState("");
  const [suggestions, setSuggestions] = useState<SuggestionsState>({
    status: "idle",
    tasks: [],
  });
  const [assigningTaskId, setAssigningTaskId] = useState<string | null>(null);
  const [removingAssignmentId, setRemovingAssignmentId] = useState<string | null>(
    null,
  );
  const [actionError, setActionError] = useState("");
  const [actionNotice, setActionNotice] = useState("");
  const assignmentInProgress = useRef(false);
  const removalInProgress = useRef(false);

  const refreshAssignments = useCallback(async () => {
    setAssignmentState({ status: "loading" });
    try {
      const assignments = await listTeacherStudentAssignments(
        teacherId,
        student.id,
      );
      setAssignmentState({ status: "loaded", assignments });
    } catch (error) {
      setAssignmentState({
        status: "error",
        message: error instanceof Error
          ? error.message
          : "Не удалось загрузить назначенные задачи.",
      });
    }
  }, [student.id, teacherId]);

  useEffect(() => {
    let active = true;
    async function loadAssignments() {
      try {
        const assignments = await listTeacherStudentAssignments(
          teacherId,
          student.id,
        );
        if (active) setAssignmentState({ status: "loaded", assignments });
      } catch (error) {
        if (!active) return;
        setAssignmentState({
          status: "error",
          message: error instanceof Error
            ? error.message
            : "Не удалось загрузить назначенные задачи.",
        });
      }
    }

    void loadAssignments();
    return () => {
      active = false;
    };
  }, [student.id, teacherId]);

  useEffect(() => {
    const query = search.trim();
    if (!query) return;

    let active = true;
    const timeout = window.setTimeout(() => {
      setSuggestions({ status: "loading", tasks: [] });
      void searchAssignableTeacherTasks(teacherId, student.id, query)
        .then((tasks) => {
          if (active) setSuggestions({ status: "loaded", tasks });
        })
        .catch((error: unknown) => {
          if (!active) return;
          setSuggestions({
            status: "error",
            message: error instanceof Error
              ? error.message
              : "Не удалось найти доступные задачи.",
          });
        });
    }, 180);
    return () => {
      active = false;
      window.clearTimeout(timeout);
    };
  }, [search, student.id, teacherId]);

  async function assignTask(task: StudentTask) {
    if (assignmentInProgress.current) return;
    assignmentInProgress.current = true;
    setAssigningTaskId(task.id);
    setActionError("");
    setActionNotice("");
    try {
      await assignTeacherTaskToStudent(teacherId, student.id, task.id);
      setSearch("");
      setSuggestions({ status: "idle", tasks: [] });
      await refreshAssignments();
      setActionNotice(`Задача «${task.title}» назначена ученику.`);
    } catch (error) {
      setActionError(error instanceof Error
        ? error.message
        : "Не удалось назначить задачу. Попробуйте ещё раз.");
    } finally {
      assignmentInProgress.current = false;
      setAssigningTaskId(null);
    }
  }

  async function removeAssignment(assignment: StudentTaskAssignment) {
    if (
      removalInProgress.current ||
      !window.confirm(`Снять с ученика задачу «${assignment.title}»?`)
    ) {
      return;
    }
    removalInProgress.current = true;
    setRemovingAssignmentId(assignment.assignmentId);
    setActionError("");
    setActionNotice("");
    try {
      await removeTeacherStudentAssignment(
        teacherId,
        student.id,
        assignment.assignmentId,
      );
      await refreshAssignments();
    } catch (error) {
      setActionError(error instanceof Error
        ? error.message
        : "Не удалось удалить назначение. Попробуйте ещё раз.");
    } finally {
      removalInProgress.current = false;
      setRemovingAssignmentId(null);
    }
  }

  return (
    <div className="student-details">
      <div className="student-details-heading">
        <button className="secondary-button" type="button" onClick={onBack}>
          <span aria-hidden="true">←</span> К ученикам
        </button>
        <p className="auth-eyebrow">Карточка ученика</p>
        <h1 id="students-title">{student.email}</h1>
      </div>

      <section className="student-assigned-section" aria-labelledby="assigned-title">
        <h2 id="assigned-title">Назначенные задачи</h2>
        {assignmentState.status === "loading" && (
          <div className="students-message" role="status">
            <span className="auth-spinner" aria-hidden="true" />
            <span>Загружаем задачи…</span>
          </div>
        )}
        {assignmentState.status === "error" && (
          <div className="tasks-error-state">
            <p className="auth-error" role="alert">
              {assignmentState.message}
            </p>
            <button
              className="secondary-button"
              type="button"
              onClick={() => void refreshAssignments()}
            >
              Повторить
            </button>
          </div>
        )}
        {assignmentState.status === "loaded" &&
          (assignmentState.assignments.length === 0
            ? (
              <p className="students-empty" role="status">
                Ученику пока не назначены задачи.
              </p>
            )
            : (
              <ul className="teacher-tasks-list">
                {assignmentState.assignments.map((assignment) => (
                  <li className="teacher-task-row" key={assignment.assignmentId}>
                    <span className="teacher-task-title">{assignment.title}</span>
                    <button
                      className="task-delete-button"
                      type="button"
                      onClick={() => void removeAssignment(assignment)}
                      disabled={removingAssignmentId !== null}
                    >
                      {removingAssignmentId === assignment.assignmentId
                        ? "Снимаем…"
                        : "Снять"}
                    </button>
                  </li>
                ))}
              </ul>
            ))}
      </section>

      <section className="student-assign-section" aria-labelledby="assign-title">
        <h2 id="assign-title">Назначить задачу</h2>
        <label className="student-task-search">
          <span>Найдите задачу по названию</span>
          <input
            type="search"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setSuggestions(event.target.value.trim()
                ? { status: "loading", tasks: [] }
                : { status: "idle", tasks: [] });
              setActionError("");
              setActionNotice("");
            }}
            autoComplete="off"
            aria-controls="task-suggestions"
            aria-expanded={suggestions.status !== "idle" && search.trim() !== ""}
            placeholder="Начните вводить название задачи"
          />
        </label>
        {suggestions.status === "loading" && (
          <p className="task-suggestion-message" role="status">
            Ищем задачи…
          </p>
        )}
        {suggestions.status === "error" && (
          <p className="auth-error" role="alert">{suggestions.message}</p>
        )}
        {suggestions.status === "loaded" && (
          suggestions.tasks.length
            ? (
              <ul
                className="task-suggestions"
                id="task-suggestions"
                role="listbox"
                aria-label="Доступные задачи"
              >
                {suggestions.tasks.map((task) => (
                  <li key={task.id}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={false}
                      onClick={() => void assignTask(task)}
                      disabled={assigningTaskId !== null}
                    >
                      <span>{task.title}</span>
                      <span>
                        {assigningTaskId === task.id ? "Назначаем…" : "Назначить"}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )
            : (
              <p className="task-suggestion-message" role="status">
                Подходящих неназначенных задач не найдено.
              </p>
            )
        )}
        {actionError && <p className="auth-error" role="alert">{actionError}</p>}
        {actionNotice && (
          <p className="profile-notice" role="status">{actionNotice}</p>
        )}
      </section>
    </div>
  );
}

export default StudentsPage;
