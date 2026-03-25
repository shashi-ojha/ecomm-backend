import dotenv from "dotenv";
dotenv.config(); // load env first

import { createServer } from "http";
import { app } from "./app.js";
import { connectDB } from "./config/db.js";

const PORT = process.env.PORT || 5000;

await connectDB(); // 1) connect DB once
const server = createServer(app); // 2) create HTTP server (future: websockets, SSE)

server.listen(PORT, () => {
  console.log(`🚀 Server running on http://localhost:${PORT}`);
});