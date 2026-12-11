import "./style.css";

const appElement = document.querySelector<HTMLDivElement>("#app")!;
const snapshotParams = new URLSearchParams(window.location.hash.replace(/^#\??/, ""));
const encodedCode = snapshotParams.get("code");

if (encodedCode) {
  const { renderSnapshot } = await import("./snapshot-route.ts");
  await renderSnapshot(appElement, encodedCode, snapshotParams);
} else {
  await import("./components/source-shot-app.ts");
  appElement.appendChild(document.createElement("source-shot-app"));
}
