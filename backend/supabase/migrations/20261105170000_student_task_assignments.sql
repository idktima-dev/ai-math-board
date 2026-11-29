CREATE TABLE IF NOT EXISTS public.student_tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  teacher_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  task_id UUID NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT student_tasks_student_task_unique UNIQUE (student_id, task_id)
);

CREATE INDEX IF NOT EXISTS student_tasks_teacher_id_idx
  ON public.student_tasks (teacher_id);

CREATE INDEX IF NOT EXISTS student_tasks_student_id_idx
  ON public.student_tasks (student_id);

CREATE INDEX IF NOT EXISTS student_tasks_task_id_idx
  ON public.student_tasks (task_id);

ALTER TABLE public.student_tasks ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.student_tasks FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.student_tasks TO authenticated;

-- This policy depends only on row ownership, so the task SELECT policy below
-- can inspect student_tasks without creating a recursive RLS policy cycle.
DROP POLICY IF EXISTS student_tasks_select_participant
  ON public.student_tasks;
CREATE POLICY student_tasks_select_participant
  ON public.student_tasks
  FOR SELECT
  TO authenticated
  USING (teacher_id = (SELECT auth.uid()) OR student_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS student_tasks_insert_teacher_owned
  ON public.student_tasks;
CREATE POLICY student_tasks_insert_teacher_owned
  ON public.student_tasks
  FOR INSERT
  TO authenticated
  WITH CHECK (
    teacher_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1
      FROM public.teacher_students AS relationship
      WHERE relationship.teacher_id = (SELECT auth.uid())
        AND relationship.student_id = student_tasks.student_id
    )
    AND EXISTS (
      SELECT 1
      FROM public.tasks AS task
      WHERE task.id = student_tasks.task_id
        AND task.teacher_id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS student_tasks_delete_teacher_owned
  ON public.student_tasks;
CREATE POLICY student_tasks_delete_teacher_owned
  ON public.student_tasks
  FOR DELETE
  TO authenticated
  USING (teacher_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS tasks_select_owner_or_assigned_student
  ON public.tasks;
CREATE POLICY tasks_select_owner_or_assigned_student
  ON public.tasks
  FOR SELECT
  TO authenticated
  USING (
    teacher_id = (SELECT auth.uid())
    OR EXISTS (
      SELECT 1
      FROM public.student_tasks AS assignment
      WHERE assignment.task_id = tasks.id
        AND assignment.student_id = (SELECT auth.uid())
    )
  );
