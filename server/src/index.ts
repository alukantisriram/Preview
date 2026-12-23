require("dotenv").config();
import fs from "fs";
import path from "path";
import express, { Request, Response, NextFunction } from "express";
import OpenAI from "openai";
import { BASE_PROMPT, getSystemPrompt, React_Prompt, Node_Prompt } from "./prompts";
import { buildLimiter, chatLimiter } from "./rateLimit";
import cors from "cors";

// Test endpoints (/test/build, /test/chat) replay stored responses without calling OpenAI.
// On by default outside production; set ENABLE_TEST_ENDPOINTS=true|false to override.
const testEndpointsEnabled =
  process.env.ENABLE_TEST_ENDPOINTS !== undefined
    ? process.env.ENABLE_TEST_ENDPOINTS === "true"
    : process.env.NODE_ENV !== "production";

if (!process.env.OPENAI_API_KEY) {
  if (!testEndpointsEnabled) {
    console.error("[Server] FATAL: OPENAI_API_KEY is not set in environment variables.");
    process.exit(1);
  }
  console.warn(
    "[Server] OPENAI_API_KEY is not set: /build and /chat will return 503. Only the /test endpoints work."
  );
}

const openai = process.env.OPENAI_API_KEY
  ? new OpenAI({ apiKey: process.env.OPENAI_API_KEY })
  : null;

function openaiClient(): OpenAI {
  if (!openai) throw new Error("OpenAI client is not configured.");
  return openai;
}

function requireOpenAI(_req: Request, res: Response, next: NextFunction): void {
  if (openai) return next();
  res.status(503).json({
    message: "OpenAI is not configured on the server (OPENAI_API_KEY is missing). Use the /test endpoints instead.",
  });
}

const app = express();
// Number of reverse proxies (e.g. nginx) in front of this server. Express then takes the
// client IP from X-Forwarded-For, so rate limits apply per user instead of per proxy.
// Keep 0 when clients connect directly, or anyone could fake their IP with that header.
const parsedTrustProxy = Number.parseInt(process.env.TRUST_PROXY ?? "0", 10);
app.set("trust proxy", Number.isNaN(parsedTrustProxy) ? 0 : parsedTrustProxy);
app.use(cors());
app.use(express.json({ limit: "1mb" }));

const parsedPort = Number.parseInt(process.env.PORT ?? "3000", 10);
const port = Number.isNaN(parsedPort) ? 3000 : parsedPort;

// ─── Optional API-key guard ────────────────────────────────────────────────
// Set SERVER_API_KEY in your .env to require callers to pass
//   Authorization: Bearer <key>
// Leave it unset to skip the check during local development.
const serverApiKey = process.env.SERVER_API_KEY?.trim();

function requireApiKey(req: Request, res: Response, next: NextFunction): void {
  if (!serverApiKey) return next(); // guard disabled
  const authHeader = req.headers["authorization"] ?? "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
  if (token !== serverApiKey) {
    res.status(401).json({ message: "Unauthorized: invalid or missing API key." });
    return;
  }
  next();
}

// Liveness check for Docker / load balancers.
app.get("/health", (_req: Request, res: Response) => {
  res.json({ ok: true });
});

// ─── Templates ─────────────────────────────────────────────────────────────
type TemplateKind = "react" | "node";
type TemplatePayload = { kind: TemplateKind; prompts: string[]; uiPrompts: string[] };

const projectFilesPrompt = (template: string) =>
  `Here is an artifact that contains all files of the project visible to you.\nConsider the contents of ALL files in the project.\n\n${template}\n\nHere is a list of files that exist on the file system but are not being shown to you:\n\n  - .gitignore\n  - package-lock.json\n`;

const TEMPLATES: Record<TemplateKind, TemplatePayload> = {
  react: {
    kind: "react",
    prompts: [BASE_PROMPT, projectFilesPrompt(React_Prompt)],
    uiPrompts: [React_Prompt],
  },
  node: {
    kind: "node",
    prompts: [projectFilesPrompt(Node_Prompt)],
    uiPrompts: [Node_Prompt],
  },
};

async function classifyPrompt(prompt: string, signal: AbortSignal): Promise<TemplatePayload | null> {
  const response = await openaiClient().chat.completions.create({
    messages: [
      {
        role: "system",
        content:
          "Return either 'node' or 'react' based on what this project should be. Only return a single word — 'node' or 'react'. Do not return anything extra.",
      },
      { role: "user", content: prompt },
    ],
    model: "gpt-4o-mini",
    max_tokens: 10,
  }, { signal });

  const answer = response.choices[0].message.content?.trim().toLowerCase() ?? "";
  return answer === "react" || answer === "node" ? TEMPLATES[answer] : null;
}

// ─── Follow-up context ─────────────────────────────────────────────────────
// Follow-ups send the current project files plus the conversation. Instead of replaying
// every past response (each one re-emitting whole files), the model gets one copy of the
// current files, the original request and the last few turns with file bodies stripped.
// The static parts (system prompt, BASE_PROMPT) come first so OpenAI's automatic prompt
// caching can reuse that prefix across requests.
type ProjectFile = { path: string; content: string };
type ConversationMessage = { role: "user" | "assistant"; content: string };

const RECENT_MESSAGES = 6;

function isProjectFileList(value: unknown): value is ProjectFile[] {
  return (
    Array.isArray(value) &&
    value.every((f) => f && typeof f.path === "string" && typeof f.content === "string")
  );
}

function isConversation(value: unknown): value is ConversationMessage[] {
  return (
    Array.isArray(value) &&
    value.length > 0 &&
    value.every(
      (m) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string"
    )
  );
}

function filesArtifact(files: ProjectFile[]) {
  const actions = files
    .map((f) => `<boltAction type="file" filePath="${f.path}">${f.content}</boltAction>`)
    .join("\n");
  return `<boltArtifact id="project-files" title="Project Files">\n${actions}\n</boltArtifact>`;
}

// Replaces artifacts in past assistant replies with a one-line summary; the current
// contents of those files are already in the project files message.
function summarizeArtifacts(content: string) {
  return content.replace(/<boltArtifact[^>]*>[\s\S]*?(?:<\/boltArtifact>|$)/g, (artifact) => {
    const files = [...artifact.matchAll(/<boltAction\s+type="file"\s+filePath="([^"]*)"/g)].map(
      (m) => m[1]
    );
    const commands = [
      ...artifact.matchAll(/<boltAction\s+type="shell">([\s\S]*?)<\/boltAction>/g),
    ].map((m) => m[1].trim());
    const parts = [
      files.length ? `updated files: ${files.join(", ")}` : "",
      commands.length ? `ran: ${commands.join("; ")}` : "",
    ].filter(Boolean);
    return parts.length ? `[Previous changes — ${parts.join("; ")}]` : "";
  });
}

function buildFollowUpMessages(
  conversation: ConversationMessage[],
  files: ProjectFile[],
  template: unknown
): OpenAI.Chat.ChatCompletionMessageParam[] {
  const recent =
    conversation.length > RECENT_MESSAGES + 1
      ? [conversation[0], ...conversation.slice(-RECENT_MESSAGES)]
      : conversation;

  const context = [
    ...(template === "react" ? [BASE_PROMPT] : []),
    projectFilesPrompt(filesArtifact(files)),
  ].map((content) => ({ role: "user" as const, content }));

  return [
    ...context,
    ...recent.map((m) =>
      m.role === "assistant" ? { ...m, content: summarizeArtifacts(m.content) } : m
    ),
  ];
}

// ─── Server-sent events ────────────────────────────────────────────────────
function startEventStream(res: Response) {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders();
}

// Aborts in-flight OpenAI calls when the client goes away, so we stop paying for tokens
// nobody will read. `close` also fires after a normal end, hence the writableEnded check.
function abortOnDisconnect(res: Response): AbortSignal {
  const controller = new AbortController();
  res.on("close", () => {
    if (!res.writableEnded) controller.abort();
  });
  return controller.signal;
}

function sendEvent(res: Response, payload: unknown) {
  res.write(`data: ${JSON.stringify(payload)}\n\n`);
}

// Streams a gpt-4o completion as `{delta}` events followed by `{done, response}`.
async function streamCompletion(
  res: Response,
  messages: OpenAI.Chat.ChatCompletionMessageParam[],
  signal: AbortSignal
) {
  const chatMessages: OpenAI.Chat.ChatCompletionMessageParam[] =
    messages[0]?.role === "system"
      ? messages
      : [{ role: "system", content: getSystemPrompt() }, ...messages];

  const stream = await openaiClient().chat.completions.create({
    messages: chatMessages,
    model: "gpt-4o",
    max_tokens: 8000,
    stream: true,
  }, { signal });

  let fullContent = "";

  for await (const chunk of stream) {
    const delta = chunk.choices[0]?.delta?.content ?? "";
    if (delta) {
      fullContent += delta;
      sendEvent(res, { delta });
    }
  }

  sendEvent(res, { done: true, response: fullContent });
  res.end();
}

function handleStreamError(res: Response, route: string, error: unknown) {
  if (error instanceof OpenAI.APIUserAbortError) {
    console.log(`[POST ${route}] Client disconnected; generation aborted.`);
    return;
  }
  console.error(`[POST ${route}] Error:`, error);
  if (!res.headersSent) {
    res.status(500).json({ message: "Internal server error." });
  } else {
    sendEvent(res, { error: "Stream interrupted." });
    res.end();
  }
}

// Initial generation: picks the starter template, sends it as the first event so the
// client can mount it and start `npm install` immediately, then streams the generated code.
app.post("/build", requireApiKey, requireOpenAI, buildLimiter, async (req: Request, res: Response) => {
  const { prompt } = req.body;

  if (!prompt || typeof prompt !== "string" || !prompt.trim()) {
    res.status(400).json({ message: "Missing or empty 'prompt' in request body." });
    return;
  }

  const signal = abortOnDisconnect(res);

  try {
    const userPrompt = prompt.trim();
    const template = await classifyPrompt(userPrompt, signal);

    if (!template) {
      res.status(422).json({ message: "Could not classify the prompt as 'react' or 'node'." });
      return;
    }

    startEventStream(res);
    sendEvent(res, { template });

    await streamCompletion(
      res,
      [...template.prompts, userPrompt].map((content) => ({ role: "user" as const, content })),
      signal
    );
  } catch (error) {
    handleStreamError(res, "/build", error);
  }
});

// Follow-up changes. Body: `{ messages, files, template }` — the user/assistant
// conversation, the current project files and the template kind from /build.
app.post("/chat", requireApiKey, requireOpenAI, chatLimiter, async (req: Request, res: Response) => {
  const { messages, files, template } = req.body;

  if (!isConversation(messages)) {
    res.status(400).json({
      message: "'messages' must be a non-empty array of { role: 'user' | 'assistant', content } objects.",
    });
    return;
  }

  if (!isProjectFileList(files)) {
    res.status(400).json({ message: "'files' must be an array of { path, content } objects." });
    return;
  }

  const signal = abortOnDisconnect(res);

  try {
    startEventStream(res);
    await streamCompletion(res, buildFollowUpMessages(messages, files, template), signal);
  } catch (error) {
    handleStreamError(res, "/chat", error);
  }
});

// ─── Test endpoints ────────────────────────────────────────────────────────
// Same request validation and SSE protocol as /build and /chat, but the "LLM output" is a
// pre-generated response from fixtures/car-showroom, streamed in small chunks to mimic a
// real model. The prompt / message content is ignored: /test/build always returns the
// car showroom site and /test/chat always adds its financing calculator.
const TEST_FIXTURE_DIR = path.join(__dirname, "..", "fixtures", "car-showroom");
const TEST_CHUNK_SIZE = 48;
const parsedTestDelay = Number.parseInt(process.env.TEST_STREAM_DELAY_MS ?? "15", 10);
const testStreamDelayMs = Number.isNaN(parsedTestDelay) ? 15 : Math.max(0, parsedTestDelay);

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function streamFixture(res: Response, content: string, signal: AbortSignal) {
  for (let i = 0; i < content.length; i += TEST_CHUNK_SIZE) {
    if (signal.aborted) return;
    sendEvent(res, { delta: content.slice(i, i + TEST_CHUNK_SIZE) });
    await sleep(testStreamDelayMs);
  }
  if (signal.aborted) return;
  sendEvent(res, { done: true, response: content });
  res.end();
}

if (testEndpointsEnabled) {
  const testBuildResponse = fs.readFileSync(path.join(TEST_FIXTURE_DIR, "build-response.txt"), "utf8");
  const testChatResponse = fs.readFileSync(path.join(TEST_FIXTURE_DIR, "chat-response.txt"), "utf8");

  app.post("/test/build", requireApiKey, buildLimiter, async (req: Request, res: Response) => {
    const { prompt } = req.body;

    if (!prompt || typeof prompt !== "string" || !prompt.trim()) {
      res.status(400).json({ message: "Missing or empty 'prompt' in request body." });
      return;
    }

    const signal = abortOnDisconnect(res);

    try {
      await sleep(400); // stands in for the gpt-4o-mini classification call
      if (signal.aborted) return;

      startEventStream(res);
      sendEvent(res, { template: TEMPLATES.react });
      await streamFixture(res, testBuildResponse, signal);
    } catch (error) {
      handleStreamError(res, "/test/build", error);
    }
  });

  app.post("/test/chat", requireApiKey, chatLimiter, async (req: Request, res: Response) => {
    const { messages, files, template } = req.body;

    if (!isConversation(messages)) {
      res.status(400).json({
        message: "'messages' must be a non-empty array of { role: 'user' | 'assistant', content } objects.",
      });
      return;
    }

    if (!isProjectFileList(files)) {
      res.status(400).json({ message: "'files' must be an array of { path, content } objects." });
      return;
    }

    // Report what the real /chat would have sent to OpenAI, to keep an eye on context size.
    const contextChars = buildFollowUpMessages(messages, files, template).reduce(
      (total, m) => total + (typeof m.content === "string" ? m.content.length : 0),
      0
    );
    console.log(
      `[POST /test/chat] ${messages.length} messages, ${files.length} files → ${contextChars} chars of context (+ system prompt).`
    );

    const signal = abortOnDisconnect(res);

    try {
      startEventStream(res);
      await streamFixture(res, testChatResponse, signal);
    } catch (error) {
      handleStreamError(res, "/test/chat", error);
    }
  });

  console.log("[Server] Test endpoints enabled: POST /test/build, POST /test/chat");
}

app.use((_req: Request, res: Response) => {
  res.status(404).json({ message: "Route not found." });
});

app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  console.error("[Server] Unhandled error:", err);
  res.status(500).json({ message: "Internal server error." });
});

app.listen(port, () => {
  console.log(`[Server] Running on port ${port}`);
});
