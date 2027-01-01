# Electron — Detailed Architecture Guide (TypeScript / Electron Main & Preload IPC, Context Isolation, Sandbox & CSP Hardening)

## 1. Renderer Process Isolation, Navigation Locks & Strict CSP

- Configure every `BrowserWindow` with `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, and `webSecurity: true`; never disable web security or enable remote modules.
- Deny arbitrary popups and external navigations using `webContents.setWindowOpenHandler(() => ({ action: 'deny' }))` and a `will-navigate` allowlist restricted strictly to trusted app origins.
- Inject a strict `Content-Security-Policy` header (`default-src 'self'; script-src 'self'; object-src 'none'`) via `session.defaultSession.webRequest.onHeadersReceived`.
- Serve bundled renderer assets through a registered custom scheme (`protocol.handle('app', ...)`) with canonical root-containment checks instead of loading raw filesystem paths.
- Deny browser permission requests (`camera`, `geolocation`, `notifications`) by default via `session.setPermissionRequestHandler` and allowlist only explicitly required capabilities.

## 2. Typed Preload Bridges & Sender-Validated Main IPC Contracts

- Expose narrow, capability-scoped async functions via `contextBridge.exposeInMainWorld`; never expose raw `ipcRenderer.invoke`, `ipcRenderer.on`, or arbitrary filesystem read/write primitives to the renderer.
- Verify `event.senderFrame?.url` against the exact allowed application origin at the top of every `ipcMain.handle` listener before parsing arguments.
- Validate every IPC argument shape, string length, and enum value in the main process as untrusted input even when the renderer is first-party.
- Use `ipcMain.handle` / `ipcRenderer.invoke` request-response promises rather than synchronous `ipcRenderer.sendSync`, which freezes the renderer compositor thread.
- Sign and notarize macOS/Windows installers and verify update package signatures in auto-update pipelines before relaunching.
