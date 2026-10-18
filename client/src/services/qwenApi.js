// src/services/qwenApi.js

const DEFAULT_MAX_TOKENS = 512;

/**
 * Calls the authenticated backend proxy endpoint for Qwen model generation.
 * 
 * @param {string} userRequest - Natural language instruction from user
 * @param {string} currentWorkspaceXml - Serialized XML of current live workspace
 * @param {number} maxNewTokens - Max generation limit (default 512)
 * @param {function} onStatus - Optional callback for UI status updates
 * @returns {Promise<{ generatedXml: string, validationStatus: string }>}
 */
export async function generateBlocklyXml(
  userRequest,
  currentWorkspaceXml,
  maxNewTokens = DEFAULT_MAX_TOKENS,
  onStatus
) {
  if (!userRequest || !userRequest.trim()) {
    throw new Error("Please enter a programming instruction.");
  }

  if (onStatus) onStatus("Connecting to authenticated Qwen backend...");

  const payload = {
    request: userRequest.trim(),
    workspace_xml: currentWorkspaceXml || '<xml xmlns="https://developers.google.com/blockly/xml"></xml>',
    max_new_tokens: Number(maxNewTokens) || DEFAULT_MAX_TOKENS
  };

  try {
    if (onStatus) onStatus("Generating XML patch with Qwen AI (ZeroGPU)...");

    const response = await fetch("/api/ai/generate", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify(payload)
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      // Differentiate error types for clear, actionable user feedback
      if (response.status === 401) {
        throw new Error(
          data.error || "Hugging Face authentication failed: Invalid or missing HF_TOKEN."
        );
      } else if (response.status === 429) {
        throw new Error(
          data.error || "Hugging Face ZeroGPU quota exceeded. Please wait for the quota cooldown."
        );
      } else if (response.status === 504) {
        throw new Error(
          data.error || "Request timed out while communicating with Hugging Face Space."
        );
      } else {
        throw new Error(data.error || `Server error (${response.status}) generating XML.`);
      }
    }

    if (!data || typeof data.generatedXml !== "string") {
      throw new Error("Invalid response format received from generation server.");
    }

    return {
      generatedXml: data.generatedXml.trim(),
      validationStatus: data.validationStatus || ""
    };
  } catch (err) {
    if (err.message && err.message.includes("Failed to fetch")) {
      throw new Error(
        "Cannot reach backend server. Please verify the Express backend is running on port 5000."
      );
    }
    throw err;
  }
}
