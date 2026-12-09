import { ApiError } from "./online/service.js";

export async function readBody(
  request: Request,
): Promise<Record<string, unknown>> {
  if (
    !request.headers
      .get("content-type")
      ?.toLowerCase()
      .startsWith("application/json")
  )
    throw new ApiError(415, "Send JSON data.");
  const reader = request.body?.getReader();
  if (!reader) throw new ApiError(400, "Missing request data.");
  const parts: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const part = await reader.read();
    if (part.done) break;
    total += part.value.length;
    if (total > 16_384) {
      await reader.cancel();
      throw new ApiError(413, "This request is too large.");
    }
    parts.push(part.value);
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    bytes.set(part, offset);
    offset += part.length;
  }
  let value: unknown;
  try {
    value = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw new ApiError(400, "Request data is not valid JSON.");
  }
  const validate = (item: unknown, depth = 0) => {
    if (depth > 14) throw new ApiError(400, "Request nesting is too deep.");
    if (item && typeof item === "object")
      for (const [key, child] of Object.entries(item)) {
        if (["__proto__", "prototype", "constructor"].includes(key))
          throw new ApiError(400, "Invalid request key.");
        validate(child, depth + 1);
      }
  };
  validate(value);
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new ApiError(400, "Send an object.");
  return value as Record<string, unknown>;
}
