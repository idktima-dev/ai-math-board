
import { getSupabaseClient } from "../lib/supabase";

const TASK_IMAGE_BUCKET = "Test-Task";
const TASK_IMAGE_PATH = "Test_Task.png";

export async function getTaskImage(): Promise<Blob> {
  const { data, error } = await getSupabaseClient()
    .storage
    .from(TASK_IMAGE_BUCKET)
    .download(TASK_IMAGE_PATH);

  if (error) {
    throw new Error(
      `Unable to load task image: ${error.message}`
    );
  }

  if (!data) {
    throw new Error(
      `No image returned for ${TASK_IMAGE_BUCKET}/${TASK_IMAGE_PATH}.`
    );
  }

  return data;
}
