import {
  type CheckSolutionRequest,
  MAX_REQUEST_BYTES,
  parseCheckSolutionRequest,
} from "./solutionChecker.ts";
import { CheckSolutionError } from "./errors.ts";

const IMAGE_SIGNATURES: Record<string, (bytes: Uint8Array) => boolean> = {
  png: (bytes) =>
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a,
  jpeg: (bytes) =>
    bytes.length >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff,
  webp: (bytes) =>
    bytes.length >= 12 &&
    String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
    String.fromCharCode(...bytes.slice(8, 12)) === "WEBP",
};
const MAX_IMAGE_DIMENSION = 8_192;
const MAX_IMAGE_PIXELS = 40_000_000;

async function readBoundedBody(request: Request): Promise<string> {
  const contentLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > MAX_REQUEST_BYTES) {
    throw new CheckSolutionError(
      "payload_too_large",
      "The request exceeds the 6 MB limit.",
      413,
    );
  }

  if (!request.body) {
    throw new CheckSolutionError(
      "invalid_request",
      "A request body is required.",
      400,
    );
  }

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    totalBytes += value.byteLength;
    if (totalBytes > MAX_REQUEST_BYTES) {
      await reader.cancel();
      throw new CheckSolutionError(
        "payload_too_large",
        "The request exceeds the 6 MB limit.",
        413,
      );
    }

    chunks.push(value);
  }

  const body = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return new TextDecoder().decode(body);
}

function readImageDimensions(
  mimeType: string,
  bytes: Uint8Array,
): { width: number; height: number } | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (mimeType === "png" && bytes.length >= 24) {
    return { width: view.getUint32(16), height: view.getUint32(20) };
  }

  if (mimeType === "jpeg") {
    let offset = 2;
    while (offset + 9 < bytes.length) {
      if (bytes[offset] !== 0xff) return null;
      const marker = bytes[offset + 1];
      offset += 2;
      if (marker === 0xd8 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7)) {
        continue;
      }
      if (offset + 2 > bytes.length) return null;
      const segmentLength = view.getUint16(offset);
      if (segmentLength < 2 || offset + segmentLength > bytes.length) return null;
      if (
        [0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf]
          .includes(marker)
      ) {
        return {
          height: view.getUint16(offset + 3),
          width: view.getUint16(offset + 5),
        };
      }
      offset += segmentLength;
    }
    return null;
  }

  if (mimeType === "webp" && bytes.length >= 25) {
    const chunk = String.fromCharCode(...bytes.slice(12, 16));
    if (chunk === "VP8X") {
      if (bytes.length < 30) return null;
      return {
        width: 1 + bytes[24] + (bytes[25] << 8) + (bytes[26] << 16),
        height: 1 + bytes[27] + (bytes[28] << 8) + (bytes[29] << 16),
      };
    }
    if (chunk === "VP8L" && bytes[20] === 0x2f && bytes.length >= 25) {
      return {
        width: 1 + (((bytes[22] & 0x3f) << 8) | bytes[21]),
        height:
          1 +
          (((bytes[24] & 0x0f) << 10) |
            (bytes[23] << 2) |
            ((bytes[22] & 0xc0) >> 6)),
      };
    }
    if (
      chunk === "VP8 " &&
      bytes.length >= 30 &&
      bytes[23] === 0x9d &&
      bytes[24] === 0x01 &&
      bytes[25] === 0x2a
    ) {
      return {
        width: view.getUint16(26, true) & 0x3fff,
        height: view.getUint16(28, true) & 0x3fff,
      };
    }
  }
  return null;
}

function validateImageSignature(dataUrl: string, label: string): void {
  const separator = dataUrl.indexOf(",");
  const mimeType = dataUrl.slice(11, dataUrl.indexOf(";"));
  const base64 = dataUrl.slice(separator + 1);
  let bytes: Uint8Array;

  try {
    bytes = Uint8Array.from(
      atob(base64),
      (character) => character.charCodeAt(0),
    );
  } catch {
    throw new CheckSolutionError(
      "invalid_image",
      `${label} contains invalid base64 image data.`,
      400,
    );
  }

  if (!IMAGE_SIGNATURES[mimeType]?.(bytes)) {
    throw new CheckSolutionError(
      "invalid_image",
      `${label} does not match its declared image format.`,
      400,
    );
  }

  const dimensions = readImageDimensions(mimeType, bytes);
  if (
    !dimensions ||
    dimensions.width <= 0 ||
    dimensions.height <= 0 ||
    dimensions.width > MAX_IMAGE_DIMENSION ||
    dimensions.height > MAX_IMAGE_DIMENSION ||
    dimensions.width * dimensions.height > MAX_IMAGE_PIXELS
  ) {
    throw new CheckSolutionError(
      "invalid_image",
      `${label} has unsupported or invalid image dimensions.`,
      400,
    );
  }
}

export async function validateRequest(
  request: Request,
): Promise<CheckSolutionRequest> {
  const contentType = request.headers.get("content-type")?.split(";")[0].trim();
  if (contentType !== "application/json") {
    throw new CheckSolutionError(
      "invalid_request",
      "Content-Type must be application/json.",
      415,
    );
  }

  let value: unknown;
  try {
    value = JSON.parse(await readBoundedBody(request));
  } catch (error) {
    if (error instanceof CheckSolutionError) throw error;
    throw new CheckSolutionError(
      "invalid_request",
      "The request body is not valid JSON.",
      400,
    );
  }

  let parsed: CheckSolutionRequest;
  try {
    parsed = parseCheckSolutionRequest(value);
  } catch (error) {
    throw new CheckSolutionError(
      "invalid_request",
      error instanceof Error ? error.message : "The request body is invalid.",
      400,
    );
  }

  if (parsed.taskImage) validateImageSignature(parsed.taskImage, "taskImage");
  validateImageSignature(parsed.solutionImage, "solutionImage");
  return parsed;
}
