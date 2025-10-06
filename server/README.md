# NCPIPE: Visual Python Pipeline Builder

## Important Note on Folder Selection
- The "Select Folder" feature in the dashboard requires a Chromium-based browser (such as Google Chrome or Microsoft Edge) and will not work in Safari or Firefox.
- For best results, use **Google Chrome** on macOS or Windows.
- To install Chrome on macOS with Homebrew:
  ```bash
  brew install --cask google-chrome
  ```
- After installing, open Chrome and (optionally) set it as your default browser:
  1. Open Chrome.
  2. Go to Chrome menu > Preferences (or press `Cmd + ,`).
  3. In the “Default browser” section, click “Make default”.

## Overview
NCPIPE lets you visually build and analyze Python function pipelines. It uses a Python backend to analyze your Python functions and a React frontend to let you drag, drop, and connect them into a workflow.

## Features
- Analyze Python functions for metadata (inputs, outputs, types, etc.)
- Visual drag-and-drop pipeline editor
- Clickable handles to filter compatible functions
- Real-time resource monitoring (CPU, RAM, GPU)
- Modular backend and frontend code

## Quick Start

### Backend
1. Install Python dependencies:
   ```bash
   pip install -r requirements.txt
   ```
2. Start the backend server:
   ```bash
   python server.py
   ```

### Frontend
1. Install Node dependencies:
   ```bash
   cd orgImpulse/reactflow-frontend
   npm install
   ```
2. Start the frontend:
   ```bash
   npm start
   ```
3. Open [http://localhost:3000](http://localhost:3000) in your browser (preferably Chrome).

## Usage
1. Click "Select Folder" and choose a folder with your Python function files.
2. Drag functions from the dashboard onto the canvas.
3. Click input/output handles to filter compatible functions.
4. Connect nodes to build your pipeline.
5. Click "Run Analysis" to execute the pipeline.

## Project Structure
- `server.py`, `function_analyzer.py`: Backend logic (Python)
- `reactflow-frontend/`: Frontend React app
- `requirements.txt`: Backend dependencies
- `README_ENHANCEMENTS.md`, `CLICKABLE_HANDLES_GUIDE.md`: Feature docs

## License
MIT
