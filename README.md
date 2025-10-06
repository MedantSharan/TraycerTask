# AI Code Assistant

A TypeScript + React application that uses OpenAI to analyze and improve code through an interactive phase-based workflow.

## Features

- Upload code files (.cpp, .py, .js, .ts, etc.)
- AI-powered code analysis with GPT
- Interactive phase planning and execution
- Drag-and-drop phase reordering
- Real-time code modifications
- Optional verification steps
- View code changes at any time

## Setup

### Backend

```bash
cd backend
npm install
npm run dev
```

Backend runs on `http://localhost:3001`

### Frontend

```bash
cd frontend
npm install
npm run dev
```

Frontend runs on `http://localhost:3000`

## Usage

1. **Start both servers** (backend on :3001, frontend on :3000)
2. **Enter your OpenAI API key** on the upload screen
3. **Upload a code file** (.cpp, .py, .js, etc.)
4. **Describe your task** (e.g., "Find errors", "Optimize code")
5. **Click Start Analysis** - AI creates a phase plan
6. **Open Phase View** to see all phases
7. **Create plans** for each phase by clicking "Create Plan"
8. **View and run plans** by expanding phases and running individual steps
9. **Verify phases** (optional) or skip to next phase
10. **View updated code** at any time using "View Code" button

## Phase Lifecycle

1. **Not Started** → Click "Create Plan"
2. **Plan Made** → Expand to see plans, run each plan
3. **Plan Implemented** → All plans completed
4. **Verified** → Optional verification or skip

## Tech Stack

- **Frontend**: React 18, TypeScript, Tailwind CSS, Vite
- **Backend**: Express, TypeScript, OpenAI API
- **Features**: Drag-and-drop, Real-time updates, File upload

## Project Structure

```
code-assistant/
├── backend/
│   ├── src/
│   │   └── index.ts          # Express server + OpenAI integration
│   ├── package.json
│   └── tsconfig.json
├── frontend/
│   ├── src/
│   │   ├── App.tsx            # Main app logic
│   │   ├── types.ts           # TypeScript types
│   │   ├── components/
│   │   │   ├── UploadView.tsx # Upload screen
│   │   │   ├── ChatView.tsx   # Chat interface
│   │   │   └── PhaseView.tsx  # Phase management
│   │   └── main.tsx
│   ├── index.html
│   ├── package.json
│   ├── tsconfig.json
│   └── vite.config.ts
└── README.md
```

## API Endpoints

- `POST /api/init` - Initialize OpenAI client
- `POST /api/analyze` - Analyze code and create phases
- `POST /api/create-plan` - Create plan for a phase
- `POST /api/run-plan` - Execute a plan step
- `POST /api/verify` - Verify phase completion

## Notes

- Requires valid OpenAI API key
- Uses GPT-3.5-turbo (can be changed to GPT-4 in backend)
- Code changes are applied in real-time
- All state managed in frontend (no database)