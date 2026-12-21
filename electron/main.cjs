const { app, BrowserWindow, shell, session } = require("electron");
const path = require("node:path");
const { fileURLToPath } = require("node:url");

function createWindow() {
  const window = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 700,
    backgroundColor: "#090d14",
    title: "CS2 Manager",
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webviewTag: false,
    },
  });

  window.once("ready-to-show", () => window.show());

  // The desktop client is a local application: external navigation must
  // never replace its trusted renderer.
  window.webContents.on("will-navigate", (event, targetUrl) => {
    const localEntry = path.join(__dirname, "..", "dist", "index.html");
    let targetPath = "";
    try {
      const parsed = new URL(targetUrl);
      if (parsed.protocol === "file:") targetPath = path.resolve(fileURLToPath(parsed));
    } catch {
      // Invalid or non-standard URLs are blocked below.
    }
    if (targetPath !== path.resolve(localEntry)) event.preventDefault();
  });

  window.webContents.setWindowOpenHandler(({ url }) => {
    try {
      const parsed = new URL(url);
      if (parsed.protocol === "https:" || parsed.protocol === "http:") {
        void shell.openExternal(parsed.toString());
      }
    } catch {
      // Ignore malformed URLs rather than handing them to the operating system.
    }
    return { action: "deny" };
  });

  window.loadFile(path.join(__dirname, "..", "dist", "index.html"));
}

app.whenReady().then(() => {
  // The game does not require browser permissions (camera, microphone,
  // geolocation or notifications); deny unexpected renderer requests.
  session.defaultSession.setPermissionRequestHandler((_webContents, _permission, callback) => {
    callback(false);
  });

  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
