// server/routes/ai.js
import express from "express";
import { Client } from "@gradio/client";

const router = express.Router();
const SPACE_NAME = "Dannydab/wdccr-qwen-api";
const ENDPOINT = "/generate_xml";

let cachedClient = null;

/**
 * Connects to the Hugging Face Space using the authenticated token from HF_TOKEN.
 * Reuses the existing client instance if healthy.
 */
async function getAuthenticatedClient() {
  const token = process.env.HF_TOKEN ? process.env.HF_TOKEN.trim() : "";
  if (!token) {
    const error = new Error("Hugging Face authentication failed: HF_TOKEN is not configured on the server.");
    error.status = 401;
    throw error;
  }

  if (cachedClient) {
    return cachedClient;
  }

  try {
    console.log(`Connecting to Hugging Face Space '${SPACE_NAME}' with authenticated token...`);
    cachedClient = await Client.connect(SPACE_NAME, {
      token: token
    });
    console.log("Successfully connected to Hugging Face Space.");
    return cachedClient;
  } catch (err) {
    cachedClient = null;
    const msg = err.message || String(err);
    console.error("Failed to connect to Hugging Face Space:", msg);

    if (msg.includes("401") || msg.toLowerCase().includes("unauthorized") || msg.toLowerCase().includes("token")) {
      const authError = new Error(`Hugging Face authentication failed: ${msg}`);
      authError.status = 401;
      throw authError;
    }

    const netError = new Error(`Failed to connect to Hugging Face Space '${SPACE_NAME}': ${msg}`);
    netError.status = 502;
    throw netError;
  }
}

/**
 * Generation route handler
 */
async function handleGenerate(req, res) {
  const { request, workspace_xml, max_new_tokens } = req.body || {};

  if (!request || !request.trim()) {
    return res.status(400).json({ error: "Please enter a programming instruction." });
  }

  const tokens = Number(max_new_tokens) || 512;
  const currentXml = workspace_xml || '<xml xmlns="https://developers.google.com/blockly/xml"></xml>';

  try {
    const client = await getAuthenticatedClient();

    console.log(`Sending prediction to ${ENDPOINT} (tokens: ${tokens})...`);
    const result = await client.predict(ENDPOINT, [
      request.trim(),
      currentXml,
      tokens
    ]);

    if (!result || !result.data || !Array.isArray(result.data)) {
      return res.status(502).json({ error: "Invalid response format received from Hugging Face Space." });
    }

    const [generatedXml, validationStatus] = result.data;

    // Return only generated data. Never expose process.env.HF_TOKEN or internal secrets.
    return res.json({
      generatedXml: typeof generatedXml === "string" ? generatedXml.trim() : "",
      validationStatus: typeof validationStatus === "string" ? validationStatus : String(validationStatus || "")
    });
  } catch (err) {
    const msg = err.message || String(err);
    console.error("AI Generation error:", msg);

    if (err.status) {
      return res.status(err.status).json({ error: err.message });
    }

    // ZeroGPU Quota Exhaustion detection
    if (msg.toLowerCase().includes("zerogpu") || msg.toLowerCase().includes("quota")) {
      return res.status(429).json({
        error: "Hugging Face ZeroGPU quota exceeded. Authenticate with a funded Hugging Face account or wait for the quota cooldown period.",
        details: msg
      });
    }

    // Authentication failure detection
    if (msg.includes("401") || msg.toLowerCase().includes("unauthorized") || msg.toLowerCase().includes("token")) {
      cachedClient = null;
      return res.status(401).json({
        error: `Hugging Face authentication failed: ${msg}`
      });
    }

    // Timeout / network error
    if (msg.includes("fetch") || msg.includes("ETIMEDOUT") || msg.includes("ECONNREFUSED")) {
      cachedClient = null;
      return res.status(504).json({
        error: `Network error or timeout communicating with Hugging Face Space: ${msg}`
      });
    }

    return res.status(500).json({
      error: `Generation failed: ${msg}`
    });
  }
}

// Support both POST /api/ai/generate and POST /api/ai
router.post("/generate", handleGenerate);
router.post("/", handleGenerate);

export default router;
