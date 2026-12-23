# Previewly

**Turn an idea into a running app, right in your browser.** Previewly is an AI app builder that streams generated project files into an editable workspace and runs the result in a live preview powered by WebContainers.

## What it does

- Creates React or Node projects from a natural language prompt
- Streams generated files and progress into the builder
- Lets you browse and edit project files
- Installs and runs generated projects in the browser
- Supports follow-up prompts that use the current project as context
- Includes fixture-backed test endpoints for trying the flow without OpenAI calls

## Project layout

| Folder | Purpose |
| --- | --- |
| `client/` | React, TypeScript, and Vite frontend |
| `server/` | Express and TypeScript API |
| `server/fixtures/` | Sample streamed responses for test mode |

## Requirements

- Node.js 18 or newer
- npm
- An OpenAI API key to generate projects with the live API (optional for test mode)

## Run locally

Install dependencies in each app:

```bash
cd server && npm install
cd ../client && npm install
```

Start the API from the `server/` directory:

```bash
cd server
npm run dev
```

For live generation, create `server/.env` with your key:

```env
OPENAI_API_KEY=your_api_key
PORT=3000
```

Start the frontend in another terminal:

```bash
cd client
npm run dev
```

Open the local URL Vite prints (usually `http://localhost:5173`). The Vite dev server proxies `/api` requests to `http://127.0.0.1:3000` by default.

## Try the demo without an API key

The server enables fixture-backed endpoints during local development. To use them, set this in `client/.env.local`:

```env
VITE_USE_TEST_API=true
VITE_API_URL=/api
VITE_API_PROXY_TARGET=http://127.0.0.1:3000
```

Then restart Vite. The test endpoints return a stored car showroom example and do not call OpenAI. The prompt is ignored in test mode.

## Configuration

### Client

Copy `client/.env.example` to `client/.env.local` and adjust as needed:

| Variable | Default | Description |
| --- | --- | --- |
| `VITE_API_URL` | `/api` | API base path or URL |
| `VITE_API_PROXY_TARGET` | `http://127.0.0.1:3000` | Backend target for Vite's `/api` proxy |
| `VITE_USE_TEST_API` | `false` | Use fixture-backed `/test/build` and `/test/chat` endpoints |

### Server

| Variable | Default | Description |
| --- | --- | --- |
| `OPENAI_API_KEY` | — | Enables live project generation |
| `PORT` | `3000` | API listening port |
| `SERVER_API_KEY` | unset | Optional bearer token required for API calls |
| `ENABLE_TEST_ENDPOINTS` | enabled outside production | Set to `true` or `false` to override test endpoint availability |
| `TEST_STREAM_DELAY_MS` | `15` | Delay between fixture stream chunks, in milliseconds |

The frontend needs cross-origin isolation for WebContainers. Vite sends the required `Cross-Origin-Embedder-Policy` and `Cross-Origin-Opener-Policy` headers during development; production hosting must send them too.

## Useful commands

```bash
# Frontend
cd client && npm run dev
cd client && npm run build
cd client && npm run lint

# Backend
cd server && npm run dev
cd server && npm run build
cd server && npm start
```

## License

MIT
