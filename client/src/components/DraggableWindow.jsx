// src/components/DraggableWindow.jsx
import React from "react";
import { Rnd } from "react-rnd";

export default function DraggableWindow({
  title,
  defaultPosition,
  defaultSize,
  children,
  onResize,
}) {
  return (
    <Rnd
      default={{
        x: defaultPosition.x,
        y: defaultPosition.y,
        width: defaultSize.width,
        height: defaultSize.height,
      }}
      bounds="window"
      minWidth={300}
      minHeight={200}
      dragHandleClassName="draggable-window-header"
      onResize={onResize}
      style={{
        display: "flex",
        flexDirection: "column",
        background: "white",
        border: "2px solid var(--scratch-header)",
        borderRadius: "8px",
        overflow: "hidden",
        zIndex: 999,
        boxShadow: "0 4px 15px rgba(0, 0, 0, 0.15)",
      }}
    >
      <div
        className="draggable-window-header"
        style={{
          background: "var(--scratch-header)",
          backgroundImage: "linear-gradient(to bottom, var(--scratch-header), var(--scratch-header-dark))",
          color: "white",
          padding: "8px 12px",
          cursor: "move",
          userSelect: "none",
          fontWeight: "bold",
          fontSize: "0.9rem",
          borderBottom: "1px solid rgba(0, 0, 0, 0.1)",
        }}
      >
        {title}
      </div>
      <div style={{ flex: 1, overflow: "hidden", position: "relative" }}>
        {children}
      </div>
    </Rnd>
  );
}
