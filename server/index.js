// server/index.js
import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";
import executeRoute from "./routes/execute.js";
import aiRoute from "./routes/ai.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load .env from server directory first, then root directory
dotenv.config({ path: path.join(__dirname, ".env") });
dotenv.config({ path: path.join(__dirname, "..", ".env") });

const app = express();

app.use(cors());
app.use(express.json());

// Routes
app.use("/api/execute", executeRoute);
app.use("/api/ai", aiRoute);

// Health check
app.get("/", (req, res) => {
  res.send("WDCCR backend server is running.");
});

app.get("/api/health", (req, res) => {
  res.json({
    status: "ok",
    hasHfToken: Boolean(process.env.HF_TOKEN)
  });
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT} (HF_TOKEN configured: ${Boolean(process.env.HF_TOKEN)})`);
});
