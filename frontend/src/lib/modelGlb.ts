const MAX_MODEL_BYTES = 5 * 1024 * 1024;

export async function boundedGlbObjectUrl(url: string, signal: AbortSignal): Promise<string> {
  const target = new URL(url, window.location.origin);
  if (target.origin !== window.location.origin) throw new Error("Invalid model URL");
  const response = await fetch(target, { signal, credentials: "omit" });
  if (!response.ok || !response.body) throw new Error("Model unavailable");
  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = response.body.getReader();
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_MODEL_BYTES) throw new Error("Model too large");
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  const view = new DataView(bytes.buffer);
  if (size < 12 || view.getUint32(0, true) !== 0x46546c67 ||
      view.getUint32(4, true) !== 2 || view.getUint32(8, true) !== size) throw new Error("Invalid GLB");
  return URL.createObjectURL(new Blob([bytes.buffer], { type: "model/gltf-binary" }));
}
