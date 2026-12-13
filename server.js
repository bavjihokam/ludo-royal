// Custom Node HTTP Server hosting Next.js App Router (Webpack) + Socket.IO Real-Time Engine
const fs = require("fs");
const path = require("path");
const http = require("http");
const next = require("next");
const { attachSocketServer } = require("./server/socket.js");

// Load .env.local if present (without extra dotenv dependency)
function loadEnvFile(filename) {
  const fullPath = path.join(__dirname, filename);
  if (!fs.existsSync(fullPath)) return;
  const lines = fs.readFileSync(fullPath, "utf8").split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!(key in process.env)) {
      process.env[key] = val;
    }
  }
}

loadEnvFile(".env.local");
loadEnvFile(".env");

const dev = process.env.NODE_ENV !== "production";
const hostname = process.env.HOSTNAME || "0.0.0.0";
const port = parseInt(process.env.PORT || "3000", 10);

const app = next({ dev, webpack: true, hostname, port });
const handle = app.getRequestHandler();

app
  .prepare()
  .then(() => {
    const server = http.createServer((req, res) => {
      // Let Socket.IO handle its own endpoint completely
      if (req.url && req.url.startsWith("/socket.io")) {
        return;
      }
      handle(req, res).catch((err) => {
        console.error("[Next Request Error]", err);
        if (!res.headersSent) {
          res.statusCode = 500;
          res.end("Internal Server Error");
        }
      });
    });

    attachSocketServer(server);

    server.listen(port, hostname, () => {
      console.log(`> Ludo Royal ready on http://${hostname}:${port} (${dev ? "dev" : "production"})`);
    });
  })
  .catch((err) => {
    console.error("[Ludo Royal Startup Failed]", err);
    process.exit(1);
  });
