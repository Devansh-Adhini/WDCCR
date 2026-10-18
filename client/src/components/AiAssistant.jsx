import React, { useState, useRef, useEffect } from "react";
import "./AiAssistant.css";

const QUICK_PROMPTS = [
  "How do I move the chicken forward?",
  "How do loops work?",
  "How do I use if-conditions?"
];

export default function AiAssistant({ onSendMessage, onOpenGenerator }) {
  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const [hasUnread, setHasUnread] = useState(true);
  const [messages, setMessages] = useState([
    {
      id: 1,
      sender: "assistant",
      text: "👋 Hi! I'm your coding assistant. Ask me questions about Blockly, moving the chicken, loops, or logic!",
      time: getCurrentTime()
    }
  ]);

  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);

  function getCurrentTime() {
    const now = new Date();
    return now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }

  // Scroll to bottom whenever messages or typing state update
  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, isTyping, isOpen]);

  // Focus input when opened
  useEffect(() => {
    if (isOpen) {
      setHasUnread(false);
      setTimeout(() => {
        inputRef.current?.focus();
      }, 200);
    }
  }, [isOpen]);

  const toggleOpen = () => {
    setIsOpen(prev => !prev);
  };

  const handleSend = async (textToSend) => {
    const query = (textToSend || input).trim();
    if (!query || isTyping) return;

    const userMessage = {
      id: Date.now(),
      sender: "user",
      text: query,
      time: getCurrentTime()
    };

    setMessages(prev => [...prev, userMessage]);
    setInput("");
    setIsTyping(true);

    try {
      if (typeof onSendMessage === "function") {
        const response = await onSendMessage(query);
        if (response) {
          setMessages(prev => [
            ...prev,
            {
              id: Date.now() + 1,
              sender: "assistant",
              text: response,
              time: getCurrentTime()
            }
          ]);
          setIsTyping(false);
          return;
        }
      }

      // Default simulated responses for testing the interface
      setTimeout(() => {
        let reply = "I understand! Once connected to the backend AI, I'll generate custom code and explanations for that.";
        const lower = query.toLowerCase();

        if (lower.includes("move") || lower.includes("chicken")) {
          reply = "To move the chicken, drag a 'move forward' block from the Toolbox into your workspace, then click 'Run'!";
        } else if (lower.includes("loop") || lower.includes("repeat")) {
          reply = "Loops let you repeat actions! Grab a 'repeat N times' block from the Control category and put movement blocks inside it.";
        } else if (lower.includes("if") || lower.includes("condition")) {
          reply = "If-conditions check whether something is true (like 'if egg exists') before executing enclosed blocks.";
        }

        setMessages(prev => [
          ...prev,
          {
            id: Date.now() + 1,
            sender: "assistant",
            text: reply,
            time: getCurrentTime()
          }
        ]);
        setIsTyping(false);
      }, 700);

    } catch (err) {
      console.error("AI assistant error:", err);
      setMessages(prev => [
        ...prev,
        {
          id: Date.now() + 1,
          sender: "assistant",
          text: "Oops, something went wrong while processing your request. Please try again.",
          time: getCurrentTime()
        }
      ]);
      setIsTyping(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleClearChat = () => {
    setMessages([
      {
        id: Date.now(),
        sender: "assistant",
        text: "Chat cleared! How can I help you next?",
        time: getCurrentTime()
      }
    ]);
  };

  return (
    <div className="ai-assistant-wrapper">
      {/* Floating Action Circle Button */}
      <button 
        className="ai-fab-button"
        onClick={toggleOpen}
        aria-label="Toggle AI Assistant"
        title="Chat with AI Assistant"
        style={{ display: isOpen ? "none" : "flex" }}
      >
        {/* Sparkle / Chat SVG Icon */}
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path>
          <path d="M9.5 9h.01"></path>
          <path d="M14.5 9h.01"></path>
        </svg>
        {hasUnread && <span className="ai-fab-badge" />}
      </button>

      {/* Expandable Chat Window */}
      <div className={`ai-chat-window ${isOpen ? "open" : "closed"}`}>
        {/* Header */}
        <div className="ai-chat-header">
          <div className="ai-header-left">
            <div className="ai-avatar">🐔</div>
            <div>
              <div className="ai-header-title">AI Assistant</div>
              <div className="ai-header-status">
                <span className="ai-status-dot"></span>
                <span>Ready to help</span>
              </div>
            </div>
          </div>
          <div className="ai-header-actions">
            {onOpenGenerator && (
              <button 
                className="ai-action-btn" 
                onClick={() => {
                  toggleOpen();
                  onOpenGenerator();
                }}
                title="Open AI Block Generator"
                style={{ fontSize: "12px", width: "auto", padding: "0 6px" }}
              >
                ✨ Generator
              </button>
            )}
            <button 
              className="ai-action-btn" 
              onClick={handleClearChat}
              title="Reset conversation"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="1 4 1 10 7 10"></polyline>
                <path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"></path>
              </svg>
            </button>
            <button 
              className="ai-action-btn" 
              onClick={toggleOpen}
              title="Close chat"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="18" y1="6" x2="6" y2="18"></line>
                <line x1="6" y1="6" x2="18" y2="18"></line>
              </svg>
            </button>
          </div>
        </div>

        {/* Messages Body */}
        <div className="ai-chat-body">
          {messages.map((msg) => (
            <div key={msg.id} className={`ai-message ${msg.sender}`}>
              <div className="ai-message-bubble">{msg.text}</div>
              <div className="ai-message-time">{msg.time}</div>
            </div>
          ))}

          {/* Quick Prompts shown only initially when 1 message */}
          {messages.length === 1 && (
            <div className="ai-quick-prompts">
              <span className="ai-quick-title">Suggestions to ask:</span>
              {QUICK_PROMPTS.map((prompt, i) => (
                <button 
                  key={i} 
                  className="ai-prompt-chip" 
                  onClick={() => handleSend(prompt)}
                >
                  💡 {prompt}
                </button>
              ))}
            </div>
          )}

          {/* Typing Indicator */}
          {isTyping && (
            <div className="ai-message assistant">
              <div className="ai-typing-indicator">
                <div className="ai-typing-dot"></div>
                <div className="ai-typing-dot"></div>
                <div className="ai-typing-dot"></div>
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Input Footer */}
        <div className="ai-chat-footer">
          <input
            ref={inputRef}
            type="text"
            className="ai-chat-input"
            placeholder="Ask AI assistant anything..."
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
          />
          <button
            className="ai-send-button"
            onClick={() => handleSend()}
            disabled={!input.trim() || isTyping}
            aria-label="Send message"
            title="Send"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <line x1="22" y1="2" x2="11" y2="13"></line>
              <polygon points="22 2 15 22 11 13 2 9 22 2"></polygon>
            </svg>
          </button>
        </div>
      </div>
    </div>
  );
}
