import {
  exportToBlob,
} from "@excalidraw/excalidraw";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import {
  MAX_IMAGE_BYTES,
  MAX_SCENE_ELEMENTS,
  MAX_SCENE_TEXT_LENGTH,
  type CommentLanguage,
  type CheckSolutionRequest,
  type SceneElementSummary,
  type SceneElementType,
} from "../types/solutionChecker";
import { removeAiFeedbackAnnotations } from "./solutionAnnotationsCore";
import type { TaskContent } from "./tasks";

const MAX_IMAGE_DIMENSION = 2_048;
const MAX_COMPRESSED_IMAGE_BYTES = MAX_IMAGE_BYTES;
const CHECKABLE_ELEMENT_TYPES = new Set<string>([
  "text",
  "freedraw",
  "rectangle",
  "diamond",
  "ellipse",
  "line",
  "arrow",
  "image",
  "frame",
  "magicframe",
  "embeddable",
  "iframe",
]);

function isFiniteSceneCoordinate(value: number): boolean {
  return Number.isFinite(value) && Math.abs(value) <= 100_000;
}

function summarizeScene(
  elements: ReturnType<ExcalidrawImperativeAPI["getSceneElements"]>,
): SceneElementSummary[] {
  return removeAiFeedbackAnnotations(elements)
    .slice(0, MAX_SCENE_ELEMENTS)
    .flatMap((element, order) => {
      if (
        !CHECKABLE_ELEMENT_TYPES.has(element.type) ||
        !isFiniteSceneCoordinate(element.x) ||
        !isFiniteSceneCoordinate(element.y) ||
        !isFiniteSceneCoordinate(element.width) ||
        !isFiniteSceneCoordinate(element.height) ||
        element.width < 0 ||
        element.height < 0
      ) {
        return [];
      }

      const summary: SceneElementSummary = {
        order,
        type: element.type as SceneElementType,
        x: element.x,
        y: element.y,
        width: element.width,
        height: element.height,
      };

      if (element.type === "text") {
        const text = element.text.slice(0, MAX_SCENE_TEXT_LENGTH);
        if (text) summary.text = text;
      }

      return [summary];
    });
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  quality: number,
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error("The browser could not encode the image."));
        }
      },
      "image/jpeg",
      quality,
    );
  });
}

async function compressImage(image: Blob): Promise<Blob> {
  if (!["image/png", "image/jpeg", "image/webp"].includes(image.type)) {
    throw new Error("Поддерживаются только изображения PNG, JPEG и WebP.");
  }

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(image);
  } catch {
    throw new Error("Не удалось прочитать изображение задачи или решения.");
  }

  try {
    const scale = Math.min(
      1,
      MAX_IMAGE_DIMENSION / Math.max(bitmap.width, bitmap.height),
    );
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) {
      throw new Error("Не удалось подготовить изображение к проверке.");
    }

    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

    for (const quality of [0.9, 0.82, 0.72, 0.62]) {
      const compressed = await canvasToBlob(canvas, quality);
      if (compressed.size <= MAX_COMPRESSED_IMAGE_BYTES) {
        return compressed;
      }
    }

    throw new Error(
      "Изображение слишком большое для отправки. Уменьшите его размер и попробуйте снова.",
    );
  } finally {
    bitmap.close();
  }
}

async function toDataUrl(image: Blob): Promise<string> {
  const compressed = await compressImage(image);
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
      } else {
        reject(new Error("Не удалось подготовить изображение к проверке."));
      }
    };
    reader.onerror = () =>
      reject(new Error("Не удалось подготовить изображение к проверке."));
    reader.readAsDataURL(compressed);
  });
}

export async function buildCheckSolutionRequest(
  taskImage: Blob,
  api: ExcalidrawImperativeAPI,
  commentLanguage: CommentLanguage,
): Promise<CheckSolutionRequest> {
  const elements = removeAiFeedbackAnnotations(api.getSceneElements());
  if (elements.length === 0) {
    throw new Error("Сначала добавьте решение на доску.");
  }

  let solutionSnapshot: Blob;
  try {
    solutionSnapshot = await exportToBlob({
      elements,
      appState: api.getAppState(),
      files: api.getFiles(),
      mimeType: "image/png",
      maxWidthOrHeight: MAX_IMAGE_DIMENSION,
    });
  } catch {
    throw new Error("Не удалось подготовить снимок доски. Попробуйте ещё раз.");
  }

  return buildCheckSolutionRequestFromImages(
    taskImage,
    solutionSnapshot,
    commentLanguage,
    summarizeScene(elements),
  );
}

export async function buildUploadedSolutionRequest(
  taskImage: Blob,
  solutionImage: Blob,
  commentLanguage: CommentLanguage,
): Promise<CheckSolutionRequest> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(solutionImage);
  } catch {
    throw new Error("Не удалось прочитать фотографию решения.");
  }
  try {
    if (bitmap.width <= 0 || bitmap.height <= 0) {
      throw new Error("Размер изображения решения некорректен.");
    }
  } finally {
    bitmap.close();
  }

  return buildCheckSolutionRequestFromImages(
    taskImage,
    solutionImage,
    commentLanguage,
  );
}

export async function buildStructuredTaskSolutionRequest(
  taskContent: TaskContent,
  api: ExcalidrawImperativeAPI,
  commentLanguage: CommentLanguage,
): Promise<CheckSolutionRequest> {
  const elements = removeAiFeedbackAnnotations(api.getSceneElements());
  if (elements.length === 0) {
    throw new Error("Сначала добавьте решение на доску.");
  }

  let solutionSnapshot: Blob;
  try {
    solutionSnapshot = await exportToBlob({
      elements,
      appState: api.getAppState(),
      files: api.getFiles(),
      mimeType: "image/png",
      maxWidthOrHeight: MAX_IMAGE_DIMENSION,
    });
  } catch {
    throw new Error("Не удалось подготовить снимок доски. Попробуйте ещё раз.");
  }

  return buildStructuredTaskRequest(
    taskContent,
    solutionSnapshot,
    commentLanguage,
    summarizeScene(elements),
  );
}

export async function buildUploadedStructuredTaskRequest(
  solutionImage: Blob,
  taskContent: TaskContent,
  commentLanguage: CommentLanguage,
): Promise<CheckSolutionRequest> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(solutionImage);
  } catch {
    throw new Error("Не удалось прочитать фотографию решения.");
  }
  try {
    if (bitmap.width <= 0 || bitmap.height <= 0) {
      throw new Error("Размер изображения решения некорректен.");
    }
  } finally {
    bitmap.close();
  }

  return buildStructuredTaskRequest(taskContent, solutionImage, commentLanguage);
}

async function buildCheckSolutionRequestFromImages(
  taskImage: Blob,
  solutionImage: Blob,
  commentLanguage: CommentLanguage,
  sceneElements?: SceneElementSummary[],
): Promise<CheckSolutionRequest> {
  const request: CheckSolutionRequest = {
    taskImage: await toDataUrl(taskImage),
    solutionImage: await toDataUrl(solutionImage),
    commentLanguage,
    ...(sceneElements ? { sceneElements } : {}),
  };

  const requestSize = new TextEncoder().encode(JSON.stringify(request)).byteLength;
  if (requestSize > 6_000_000) {
    throw new Error(
      "Изображения превышают допустимый размер запроса. Уменьшите их и попробуйте снова.",
    );
  }

  return request;
}

async function buildStructuredTaskRequest(
  taskContent: TaskContent,
  solutionImage: Blob,
  commentLanguage: CommentLanguage,
  sceneElements?: SceneElementSummary[],
): Promise<CheckSolutionRequest> {
  const taskContentBytes = new TextEncoder().encode(
    JSON.stringify(taskContent),
  ).byteLength;
  if (taskContentBytes > 1_000_000) {
    throw new Error("Содержимое задачи превышает допустимый размер (1 МиБ).");
  }

  const request: CheckSolutionRequest = {
    taskContent,
    solutionImage: await toDataUrl(solutionImage),
    commentLanguage,
    ...(sceneElements ? { sceneElements } : {}),
  };
  const requestSize = new TextEncoder().encode(JSON.stringify(request)).byteLength;
  if (requestSize > 6_000_000) {
    throw new Error(
      "Изображение и содержимое задачи превышают допустимый размер запроса.",
    );
  }
  return request;
}
