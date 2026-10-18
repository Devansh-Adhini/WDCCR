// src/components/Header.jsx
import React from "react";

function Header({ onRun, onStop, onSave, onLoad, onOpenAi }) {
  return (
    <header className="app-header">
      <div className="app-logo"> WDCCR - Why Did the Chicken Cross the Road? </div>
      <div className="header-buttons">
        <button className="run-button" onClick={onRun}>
          ▶ Run
        </button>
        <button className="stop-button" onClick={onStop}>
          ■ Stop
        </button>
      </div>
      <div className="file-buttons">
        <button onClick={onSave}>
          Save
        </button>
        <button onClick={onLoad}>
          Load
        </button>
      </div>
      <div className="ai-buttons">
        <button 
          className="ai-header-button" 
          onClick={onOpenAi}
          style={{
            backgroundColor: "#2e7d32",
            display: "flex",
            alignItems: "center",
            gap: "6px"
          }}
          title="Open AI Assistant"
        >
          <span>✨</span> Generate with AI
        </button>
      </div>
    </header>
  );
}

export default Header;
