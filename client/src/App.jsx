// src/App.jsx
import React, { useRef, useState, useCallback, useEffect } from "react";
import Header from "./components/Header";
import MainLayout from "./layouts/MainLayout";
import * as Blockly from "blockly";
import JSInterpreterRunner from "./components/JSInterpreterRunner";
import { saveWorkspace } from "./components/SaveWorkspace";
import { loadWorkspace } from "./components/LoadWorkspace";
import TerminalPane from "./components/TerminalPane";
import ConsolePane from "./components/ConsolePane"; 
import DraggableWindow from "./components/DraggableWindow";
import AiAssistant from "./components/AiAssistant";
import AiAssistantModal from "./components/AiAssistantModal";
import "./App.css";

function App() {
  const [generatedCode, setGeneratedCode] = useState("");
  const [terminalOutput, setTerminalOutput] = useState("");
  const [dockInfo, setDockInfo] = useState({ docked: false, edge: null, dockSize: {} });
  const [pendingInputCallback, setPendingInputCallback] = useState(null);
  const [mascotHandler, setMascotHandler] = useState(null);
  const [isAiModalOpen, setIsAiModalOpen] = useState(false);

  const interpreterRef = useRef(null);
  const terminalPaneRef = useRef(null);
  const workspaceRef = useRef(null);

  useEffect(() => {
    const workspace = Blockly.inject("blocklyDiv", {
      toolbox: document.getElementById("toolbox"),
    });
    workspaceRef.current = workspace;
    console.log("Blockly workspace initialized!");
    return () => workspace.dispose();
  }, []);

  const clearTerminal = () => {
    setTerminalOutput("");
  };

  const handleRun = () => {
    console.log("Run button clicked");
    clearTerminal();
    setTimeout(() => {
      if (interpreterRef.current) {
        interpreterRef.current.runCode();
      } else {
        console.error("Interpreter not available!");
      }
    }, 100);
  };

  const handleStop = () => {
    console.log("Stop clicked");
    if (interpreterRef.current) {
      interpreterRef.current.stopCode();
    }
    if (mascotHandler) {
      mascotHandler({ action: "stop" });
    }
  };

  const handleUserInput = (input) => {
    console.log("User input:", input);
    if (input.trim().toLowerCase() === "clear") {
      clearTerminal();
      return;
    }
    setTerminalOutput(prev => prev + "\r\nUser input: " + input);
  };

  const handleSave = () => {
    console.log("handleSave clicked!");
    const workspace = Blockly.getMainWorkspace();
    if (!workspace) {
      console.error("Error: Blockly workspace is not initialized.");
      return;
    }
    const allBlocks = workspace.getAllBlocks();
    console.log(`Total Blocks in Workspace: ${allBlocks.length}`);
    if (allBlocks.length === 0) {
      console.warn("Warning: No blocks in the workspace to save.");
      return;
    }
    try {
      const xmlDom = Blockly.Xml.workspaceToDom(workspace);
      const xmlText = Blockly.Xml.domToText(xmlDom);
      console.log("Workspace XML:", xmlText);
      saveWorkspace(xmlText, "my_workspace.xml");
    } catch (error) {
      console.error("Error saving workspace:", error);
    }
  };

  const handleLoad = () => {
    loadWorkspace((xmlText) => {
      if (!xmlText) {
        console.warn("No workspace data loaded.");
        return;
      }
      try {
        const workspace = Blockly.getMainWorkspace();
        if (!workspace) {
          throw new Error("Blockly workspace not initialized.");
        }
        if (!Blockly.Xml) {
          throw new Error("Blockly.Xml is not available. Ensure Blockly is correctly imported.");
        }
        const parser = new DOMParser();
        const xmlDom = parser.parseFromString(xmlText, "text/xml");
        workspace.clear();
        Blockly.Xml.domToWorkspace(xmlDom.documentElement, workspace);
        console.log("Workspace loaded successfully!");
      } catch (err) {
        console.error("Error loading workspace:", err);
      }
    });
  };

  const workspaceStyle = {
    flex: 1,
    transition: "all 0.3s ease",
  };

  if (dockInfo.docked) {
    if (dockInfo.edge === "left") workspaceStyle.marginLeft = dockInfo.dockSize.width;
    else if (dockInfo.edge === "right") workspaceStyle.marginRight = dockInfo.dockSize.width;
    else if (dockInfo.edge === "top") workspaceStyle.marginTop = dockInfo.dockSize.height;
    else if (dockInfo.edge === "bottom") workspaceStyle.marginBottom = dockInfo.dockSize.height;
  }

  const handleCommandFromConsole = useCallback((handleCommand) => {
    console.log("Setting mascot handler:", handleCommand);
    setMascotHandler(() => handleCommand);
  }, []);

  const handleTerminalResize = () => {
    if (terminalPaneRef.current && terminalPaneRef.current.resizeTerminal) {
      setTimeout(() => {
        terminalPaneRef.current.resizeTerminal();
      }, 50);
    }
  };

  return (
    <div className="app-container">
      <Header 
        onRun={handleRun} 
        onStop={handleStop} 
        onSave={handleSave} 
        onLoad={handleLoad} 
        onOpenAi={() => setIsAiModalOpen(true)}
      />
      <div className="main-content" style={{ position: "relative" }}>
        <div className="workspace-panel" style={workspaceStyle}>
          <MainLayout
            setGeneratedCode={setGeneratedCode}
            onWorkspaceChange={undefined}
            onMascotCommand={mascotHandler}
          />
        </div>

        <DraggableWindow
          title="Mascot Window"
          defaultPosition={{ x: window.innerWidth - 460, y: 20 }}
          defaultSize={{ width: 440, height: 390 }}
        >
          <ConsolePane onCommand={handleCommandFromConsole} />
        </DraggableWindow>

        <DraggableWindow
          title="Output Terminal"
          defaultPosition={{ x: window.innerWidth - 480, y: 430 }}
          defaultSize={{ width: 460, height: 320 }}
          onResize={handleTerminalResize}
        >
          <TerminalPane
            ref={terminalPaneRef}
            terminalOutput={terminalOutput}
            onUserInput={handleUserInput}
            pendingInputCallback={pendingInputCallback}
            clearPendingInputCallback={() => setPendingInputCallback(null)}
          />
          <JSInterpreterRunner
            ref={interpreterRef}
            code={generatedCode}
            setTerminalOutput={setTerminalOutput}
          />
        </DraggableWindow>
      </div>
      <AiAssistant onOpenGenerator={() => setIsAiModalOpen(true)} />
      <AiAssistantModal
        isOpen={isAiModalOpen}
        onClose={() => setIsAiModalOpen(false)}
        workspace={window.blocklyWorkspace || Blockly.getMainWorkspace()}
      />
    </div>
  );
  
}

export default App;
