import { buildExpressApp } from "./app.js";

const PORT = Number(process.env.PORT || 4000);
const app = buildExpressApp();
const server = app.listen(PORT, () => {
  console.log(JSON.stringify({ level: "INFO", service: "routesphere-express-api", event: "started", port: PORT }));
});

function shutdown(signal: string) {
  console.log(JSON.stringify({ level: "INFO", service: "routesphere-express-api", event: "shutdown", signal }));
  server.close(() => process.exit(0));
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
