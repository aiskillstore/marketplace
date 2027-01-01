# Electron — Pre-Release Verification Checklist

## 1. Configuration & Baseline Gates

- [ ] Every `BrowserWindow` enforces `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, and `webSecurity: true`.
- [ ] `setWindowOpenHandler` denies unauthorized popups, `will-navigate` enforces `ALLOWED_ORIGIN`, and default permissions fail closed.
- [ ] Every `ipcMain.handle` channel validates `event.senderFrame.url` origin and strictly parses untrusted renderer payloads.

## 2. Runtime & Reliability Verification

- [ ] DevTools check in packaged renderer confirms `typeof require === 'undefined'` and `typeof process === 'undefined'`.
- [ ] Attempting `window.open` or navigating to an external HTTPS domain is blocked cleanly by main-process listeners.
- [ ] IPC unit tests verify unknown origins and invalid payload types throw before mutating main-process state.
