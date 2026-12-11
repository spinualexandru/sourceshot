function decodeBase64Code(encodedCode: string) {
  const normalizedCode = encodedCode
    .trim()
    .replace(/-/g, "+")
    .replace(/_/g, "/")
    .replace(/\s/g, "+");
  const paddingLength = (4 - (normalizedCode.length % 4)) % 4;
  const base64Code = normalizedCode + "=".repeat(paddingLength);
  const binaryCode = atob(base64Code);
  const bytes = Uint8Array.from(binaryCode, (character) => character.charCodeAt(0));
  return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
}

export async function renderSnapshot(
  element: HTMLElement,
  encodedCode: string,
  params: URLSearchParams,
) {
  document.body.classList.add("is-snapshot-route");
  const status = document.createElement("div");
  status.className = "snapshot-route-status";
  element.appendChild(status);

  let code: string;
  try {
    code = decodeBase64Code(encodedCode);
  } catch (error: unknown) {
    console.error("Failed to decode snapshot hash", error);
    status.setAttribute("role", "alert");
    status.textContent = "Could not decode snapshot code.";
    return;
  }

  status.textContent = "Rendering snapshot...";
  try {
    const { openPageSnapshot } = await import("./snapshot-export.ts");
    await openPageSnapshot(code, params.get("language") ?? params.get("lang"), params.get("theme"));
  } catch (error: unknown) {
    console.error("Failed to render snapshot from hash", error);
    status.setAttribute("role", "alert");
    status.textContent = "Could not render snapshot.";
  }
}
