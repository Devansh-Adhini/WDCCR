# Why Did the Chicken Cross the Road? – A Programming Language 🐔

A visual programming language designed to teach core programming concepts in a fun and intuitive, game-like environment.

---

## Table of Contents

- [About](#about)
- [Features](#features)
- [Installation & Setup](#installation--setup)
- [Usage](#usage)
- [Language Concepts](#language-concepts)

---

## About

This project presents a playful yet educational visual programming language built around the classic joke *"Why Did the Chicken Cross the Road?"*, guiding users through fundamental programming paradigms — like sequence, conditionals, loops, and functions — using an interactive block-based interface.

**GitHub Repo:**  
https://github.com/Devansh-Adhini/WDCCR

---

## Features

- **Drag & Drop Blocks**: Chain commands like `moveChicken()` or `ifEggExists() → doAction()`.
- **Real-time Execution**: See immediate results of block arrangements.
- **Fine-Tuned Qwen AI Assistant**: Generate and patch visual code directly using natural language instructions powered by fine-tuned Qwen 2.5 Coder on Hugging Face Spaces (`Dannydab/wdccr-qwen-api`).
- **Workspace Preservation Engine**: 6-level validation, seamless block replacement with preserved connections, and non-destructive additions.
- **Educational Targets**: Covers control structures, iteration, variable usage, and algorithms.
- **Extensible Architecture**: Supports adding custom blocks, mascot animations, and custom code generation.

---

## Installation & Setup

1. **Clone the repository**  
   ```bash
   git clone https://github.com/Devansh-Adhini/WDCCR.git
   cd WDCCR
   ```

2. **Install dependencies**
   ```bash
   npm install
   npm install --prefix client
   npm install --prefix server
   ```

3. **Configure Environment Variables**
   Create a `.env` file in the root or `server/` directory (see `.env.example`):
   ```bash
   cp .env.example .env
   ```
   Add your Hugging Face read access token:
   ```env
   HF_TOKEN=your_huggingface_read_token_here
   ```

4. **Run the application**
   ```bash
   npm run dev
   ```
   - Vite frontend: `http://localhost:5173`
   - Express backend: `http://localhost:5000`

---

## Usage

1. **Create or open a project.**
2. **Drag blocks** (e.g., `moveForward`, `turnLeft`, `loop`, `if`) onto the canvas.
3. **Use the AI Assistant**: Click **"✨ Generate with AI"**, type your natural-language request (e.g., *"define a function with x and y returning their sum"* or *"sort array arr with bubble sort"*), preview the validated XML patch, and apply directly to your workspace.
4. **Run, debug, and reset** your sequence to guide the chicken across the road!

---

## Language Concepts

| Block Type            | Description                              |
|-----------------------|------------------------------------------|
| `moveChicken()`       | Moves the chicken one step forward       |
| `turnLeft()/turnRight()` | Alters movement direction               |
| `loop(n)`             | Repeats enclosed blocks `n` times        |
| `if … then …`         | Conditional execution                    |
| `function()`          | Define reusable code blocks              |
