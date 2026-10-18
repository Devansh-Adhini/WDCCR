// src/components/AiAssistantModal.jsx
import React, { useState, useEffect, useRef } from "react";
import PropTypes from "prop-types";
import { generateBlocklyXml } from "../services/qwenApi";
import { serializeWorkspace, validateXmlPatch, applyXmlPatch } from "../utils/workspacePatcher";
import "./AiAssistantModal.css";

const EXAMPLE_PROMPTS = [
  "Create a function that accepts arguments x and y and returns their sum",
  "Make the chicken walk 10 steps and turn around",
  "Implement Bubble Sort manually on a list without using the built-in sort block",
  "Delay for 2 seconds and make the chicken say Hello"
];

export default function AiAssistantModal({ isOpen, onClose, workspace, onApplied }) {
  const [prompt, setPrompt] = useState("");
  const [maxTokens, setMaxTokens] = useState(512);
  const [isGenerating, setIsGenerating] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const [generatedXml, setGeneratedXml] = useState("");
  const [apiValidationStatus, setApiValidationStatus] = useState("");
  const [validationResult, setValidationResult] = useState(null);
  const [copied, setCopied] = useState(false);

  const textareaRef = useRef(null);

  useEffect(() => {
    if (isOpen) {
      setErrorMessage("");
      setSuccessMessage("");
      setTimeout(() => {
        textareaRef.current?.focus();
      }, 100);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleGenerate = async (queryToRun) => {
    const text = (queryToRun !== undefined ? queryToRun : prompt).trim();
    if (!text) {
      setErrorMessage("Please enter programming instructions.");
      return;
    }

    setIsGenerating(true);
    setErrorMessage("");
    setSuccessMessage("");
    setGeneratedXml("");
    setValidationResult(null);
    setStatusMessage("Preparing workspace snapshot...");

    try {
      // 1. Serialize current live workspace snapshot
      const currentXml = serializeWorkspace(workspace);

      // 2. Call Gradio Qwen model endpoint
      const { generatedXml: patchXml, validationStatus: apiStatus } = await generateBlocklyXml(
        text,
        currentXml,
        maxTokens,
        (msg) => setStatusMessage(msg)
      );

      setGeneratedXml(patchXml);
      setApiValidationStatus(apiStatus);

      // 3. Perform 6-level pre-flight patch validation
      setStatusMessage("Validating generated XML patch...");
      const validation = validateXmlPatch(patchXml, workspace);
      setValidationResult(validation);

      if (!validation.isValid) {
        setErrorMessage(validation.error || "The generated XML patch is not valid for this workspace.");
      } else {
        setStatusMessage("");
      }
    } catch (err) {
      console.error("AI Generation error:", err);
      setErrorMessage(err.message || "Failed to generate XML from AI model.");
      setStatusMessage("");
    } finally {
      setIsGenerating(false);
    }
  };

  const handleApply = () => {
    if (!validationResult || !validationResult.isValid || !generatedXml) {
      setErrorMessage("Cannot apply: XML patch has not passed validation.");
      return;
    }

    try {
      setErrorMessage("");
      // Safely apply patch with rollback guarantee
      const stats = applyXmlPatch(generatedXml, workspace);
      
      setSuccessMessage(
        `Applied successfully! (${stats.appliedAdditions} added, ${stats.appliedReplacements} modified). Previous workspace preserved.`
      );

      if (onApplied) onApplied();

      // Automatically close modal after brief confirmation
      setTimeout(() => {
        onClose();
      }, 1200);
    } catch (applyErr) {
      console.error("Failed to apply patch:", applyErr);
      setErrorMessage(applyErr.message || "Failed to apply patch to workspace.");
    }
  };

  const handleCopyXml = () => {
    if (!generatedXml) return;
    navigator.clipboard.writeText(generatedXml);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      handleGenerate();
    }
  };

  return (
    <div className="ai-modal-overlay" onClick={onClose}>
      <div className="ai-modal-container" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="ai-modal-header">
          <div className="ai-modal-header-left">
            <h3 className="ai-modal-title">
              <span>🤖</span> AI Assistant
            </h3>
            <span className="ai-modal-badge">Qwen2.5-Coder LoRA</span>
          </div>
          <button 
            className="ai-modal-close-btn" 
            onClick={onClose} 
            disabled={isGenerating}
            title="Close without changes"
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        {/* Body */}
        <div className="ai-modal-body">
          {/* Instructions Input */}
          <div className="ai-input-group">
            <label className="ai-input-label">
              <span>Programming Instructions:</span>
              <span className="ai-input-hint">Ctrl+Enter to generate</span>
            </label>
            <textarea
              ref={textareaRef}
              className="ai-textarea"
              placeholder="e.g. Create a function that adds two numbers, or make the chicken walk and flip..."
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              onKeyDown={handleKeyDown}
              disabled={isGenerating}
              rows={3}
            />
          </div>

          {/* Quick example chips */}
          <div className="ai-chips-wrapper">
            {EXAMPLE_PROMPTS.map((example, idx) => (
              <button
                key={idx}
                type="button"
                className="ai-chip"
                disabled={isGenerating}
                onClick={() => {
                  setPrompt(example);
                  handleGenerate(example);
                }}
              >
                💡 {example}
              </button>
            ))}
          </div>

          {/* Token limits & settings */}
          <div className="ai-controls-wrapper">
            <div className="ai-controls-row">
              <div className="ai-tokens-select">
                <label htmlFor="maxTokensSelect">Max Tokens:</label>
                <select
                  id="maxTokensSelect"
                  value={maxTokens}
                  onChange={(e) => setMaxTokens(Number(e.target.value))}
                  disabled={isGenerating}
                >
                  <option value={512}>512 tokens (Default - Fast)</option>
                  <option value={1024}>1024 tokens (Recommended for multi-step logic)</option>
                  <option value={2048}>2048 tokens (Complex / Full sorting algorithms)</option>
                </select>
              </div>

              <button
                className="ai-btn ai-btn-primary"
                onClick={() => handleGenerate()}
                disabled={isGenerating || !prompt.trim()}
              >
                {isGenerating ? (
                  <>
                    <span className="ai-spinner" />
                    Generating...
                  </>
                ) : (
                  "✨ Generate with AI"
                )}
              </button>
            </div>
            <div className="ai-token-hint">
              ℹ️ Longer algorithms (such as manual sorting or complex procedures) may require 1024 or 2048 tokens and additional generation time.
            </div>
          </div>

          {/* Status & Loading Banner */}
          {isGenerating && (
            <div className="ai-status-banner">
              <span className="ai-spinner" />
              <span>{statusMessage || "Communicating with Qwen model..."}</span>
            </div>
          )}

          {/* Error Banner with Categorized Messages */}
          {errorMessage && !isGenerating && (
            <div className={`ai-status-banner error ${errorMessage.toLowerCase().includes("quota") ? "quota" : ""}`}>
              {errorMessage.toLowerCase().includes("quota") || errorMessage.toLowerCase().includes("zerogpu") ? (
                <>
                  <span style={{ fontSize: "1.2rem" }}>⚡</span>
                  <div>
                    <strong>ZeroGPU Quota Notice:</strong>
                    <div style={{ marginTop: "2px" }}>{errorMessage}</div>
                  </div>
                </>
              ) : errorMessage.toLowerCase().includes("authentication") || errorMessage.toLowerCase().includes("token") ? (
                <>
                  <span style={{ fontSize: "1.2rem" }}>🔑</span>
                  <div>
                    <strong>Authentication Error:</strong>
                    <div style={{ marginTop: "2px" }}>{errorMessage}</div>
                  </div>
                </>
              ) : (
                <>
                  <span>⚠️</span>
                  <span>{errorMessage}</span>
                </>
              )}
            </div>
          )}

          {/* Success Banner */}
          {successMessage && (
            <div className="ai-status-banner success">
              <span>✅</span>
              <span>{successMessage}</span>
            </div>
          )}

          {/* Result Preview (if generated) */}
          {generatedXml && !isGenerating && (
            <div className="ai-preview-section">
              <div className="ai-preview-header">
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span>Generated XML Patch Preview</span>
                  {validationResult?.isValid ? (
                    <span className="ai-badge-valid">✓ Validated</span>
                  ) : (
                    <span className="ai-badge-invalid">✕ Validation Failed</span>
                  )}
                </div>
                <button
                  type="button"
                  className="ai-btn ai-btn-secondary"
                  style={{ padding: "3px 8px", fontSize: "0.75rem" }}
                  onClick={handleCopyXml}
                >
                  {copied ? "Copied!" : "Copy XML"}
                </button>
              </div>

              {/* Status summary */}
              {validationResult?.isValid && (
                <div className="ai-preview-stats">
                  <span>New blocks: <strong>{validationResult.additionCount}</strong></span>
                  <span>Modifications: <strong>{validationResult.replacementCount}</strong></span>
                  <span>Total blocks: <strong>{validationResult.blockCount}</strong></span>
                </div>
              )}

              {/* Raw XML */}
              <pre className="ai-xml-preview">{generatedXml}</pre>

              {apiValidationStatus && (
                <div style={{ fontSize: "0.72rem", color: "#6b7280" }}>
                  API note: {apiValidationStatus}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="ai-modal-footer">
          <button
            type="button"
            className="ai-btn ai-btn-secondary"
            onClick={onClose}
            disabled={isGenerating}
          >
            Cancel
          </button>
          <button
            type="button"
            className="ai-btn ai-btn-success"
            onClick={handleApply}
            disabled={!validationResult?.isValid || isGenerating || !generatedXml}
          >
            ✓ Apply to Workspace
          </button>
        </div>
      </div>
    </div>
  );
}

AiAssistantModal.propTypes = {
  isOpen: PropTypes.bool.isRequired,
  onClose: PropTypes.func.isRequired,
  workspace: PropTypes.object,
  onApplied: PropTypes.func
};
