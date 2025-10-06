import express, { Request, Response } from 'express';
import cors from 'cors';
import multer from 'multer';
import OpenAI from 'openai';
import dotenv from 'dotenv';

dotenv.config();

const app = express();
const upload = multer({ storage: multer.memoryStorage() });

app.use(cors());
app.use(express.json({ limit: '10mb' }));

// ---------- OpenAI Setup ----------
const OPENAI_API_KEY = process.env.OPENAI_API_KEY || '';
const OPENAI_MODEL = process.env.OPENAI_MODEL || 'gpt-4o-mini';

if (!OPENAI_API_KEY) console.warn('[WARN] OPENAI_API_KEY not set. Set it in backend/.env');

const openai = new OpenAI({ apiKey: OPENAI_API_KEY });

// ---------- Helpers ----------
type Phase = {
  id: string;
  name: string;
  description: string;
  hasVerify: boolean;
  steps?: { id: string; description: string; status: 'pending' | 'running' | 'done' | 'failed' }[];
};

type PlanJSON = {
  approach: string;
  phases: Phase[];
};

const PHASE_MIN = 3;
const PHASE_MAX = 5;
const STEP_MIN = 2;
const STEP_MAX = 5;

// ---------------- JSON Parsing ----------------
function tryParseJSON<T = any>(
  text: string
): { ok: true; data: T } | { ok: false; raw: string } {
  const clean = (s: string) => s.replace(/^\uFEFF/, '').trim();

  const attempt = (s: string) => {
    try {
      return { ok: true as const, data: JSON.parse(clean(s)) };
    } catch {
      return null;
    }
  };

  // direct parse
  const direct = attempt(text);
  if (direct) return direct;

  // fenced code blocks
  const fence =
    /```json\s*([\s\S]*?)```/i.exec(text) ||
    /```\s*([\s\S]*?)```/i.exec(text);
  if (fence && fence[1]) {
    const fenced = attempt(fence[1]);
    if (fenced) return fenced;
  }

  // after PHASE_PLAN:
  const phaseIdx = text.indexOf('PHASE_PLAN:');
  if (phaseIdx >= 0) {
    const after = text.slice(phaseIdx + 'PHASE_PLAN:'.length);
    const braceIdx = after.indexOf('{');
    if (braceIdx >= 0) {
      const candidate = after.slice(braceIdx);
      const cand = attempt(candidate);
      if (cand) return cand;
    }
  }

  // first {...last}
  const firstBrace = text.indexOf('{');
  const lastBrace = text.lastIndexOf('}');
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    const sliced = text.slice(firstBrace, lastBrace + 1);
    const span = attempt(sliced);
    if (span) return span;
  }

  return { ok: false, raw: text };
}

// ---------------- Constraints ----------------
function violatesConstraints(
  plan: PlanJSON,
  filename?: string,
  userTask?: string
): string | null {
  if (!plan || !Array.isArray(plan.phases)) return 'Missing phases array.';
  if (plan.phases.length < PHASE_MIN || plan.phases.length > PHASE_MAX) {
    return `Expected ${PHASE_MIN}-${PHASE_MAX} phases, got ${plan.phases.length}.`;
  }

  const banned = ['analyze', 'identify issues', 'analysis', 'investigate'];
  const explicitlyWantsAnalysis =
    (userTask || '').toLowerCase().includes('analyze') ||
    (userTask || '').toLowerCase().includes('analysis');

  for (const ph of plan.phases) {
    if (!ph.name || !/^[A-Z]/i.test(ph.name)) return 'Phase name invalid.';
    if (!explicitlyWantsAnalysis) {
      const lower = ph.name.toLowerCase();
      if (banned.some((b) => lower.startsWith(b)))
        return `Generic phase title detected: "${ph.name}".`;
    }
    if (!ph.description || ph.description.length < 15)
      return `Phase "${ph.name}" missing useful description.`;
  }

  return null;
}

// ---------------- OpenAI Chat Wrapper ----------------
async function chatJSON(
  messages: OpenAI.Chat.Completions.ChatCompletionMessageParam[],
  maxTokens = 1200
) {
  const modelTry = async (model: string) =>
    openai.chat.completions.create({
      model,
      messages,
      temperature: 0,
      top_p: 1,
      max_tokens: maxTokens,
    });

  try {
    return await modelTry(OPENAI_MODEL);
  } catch (e) {
    if ((e as any)?.error?.message?.toLowerCase?.().includes('model')) {
      console.warn(`[Planner] Model "${OPENAI_MODEL}" failed, fallback → gpt-3.5-turbo`);
      return await modelTry('gpt-3.5-turbo');
    }
    throw e;
  }
}

// ---------- ROUTES ----------

// ----------- ANALYZE -----------
app.post('/api/analyze', async (req: Request, res: Response) => {
  try {
    const { code, filename, task } = req.body as {
      code: string;
      filename: string;
      task: string;
    };

    if (!OPENAI_API_KEY)
      return res.status(500).json({ error: 'Missing OpenAI key' });

    const baseMessages: OpenAI.Chat.Completions.ChatCompletionMessageParam[] = [
      {
        role: 'system',
        content: `You are a senior software engineer. Produce a concise approach and a PHASE_PLAN JSON.

CONSTRAINTS:
- Create ${PHASE_MIN}-${PHASE_MAX} verb-first, concrete, testable phases.
- Avoid generic titles like “Analyze” unless explicitly requested.
- Reference "${filename}" and relevant sections.
- Each phase must include hasVerify: true/false.
Return ONLY the PHASE_PLAN JSON, no markdown.`,
      },
      {
        role: 'user',
        content: `Task: ${task}
Filename: ${filename}
Code:
${code}`,
      },
    ];

    // --- Attempt 1
    const completion = await chatJSON(baseMessages, 1400);
    const content = completion.choices?.[0]?.message?.content || '';
    console.log("\n\n[RAW LLM OUTPUT]\n", content, "\n\n");
    const idx = content.indexOf('PHASE_PLAN:');
    const approachText = idx >= 0 ? content.slice(0, idx).trim() : '';
    const jsonText = idx >= 0 ? content.slice(idx + 'PHASE_PLAN:'.length).trim() : content;
    let parsed = tryParseJSON<PlanJSON>(jsonText);

    // --- Retry if bad parse
    if (!parsed.ok) {
      const regen = await chatJSON(
        [...baseMessages, {
  role: 'system',
  content: `You are a senior software engineer assistant.
Return ONLY a valid JSON object matching this structure — nothing else, no markdown or prose.

{
  "approach": "2-3 sentence explanation of how you'll handle the user's task on this file",
  "phases": [
    { "id": "p1", "name": "Verb-first phase title", "description": "What to do in ${filename}", "hasVerify": true },
    ...
  ]
}

Rules:
- Include 3–5 total phases.
- Each name must start with an action verb ("Refactor", "Add", "Check", etc.).
- Avoid generic titles ("Analyze", "Identify issues").
- Mention the filename (${filename}) in descriptions when possible.
- Keep output strictly JSON. No extra text, markdown, or explanations.`
}
],
        1200
      );
      const regenText = regen.choices?.[0]?.message?.content || '';
      parsed = tryParseJSON<PlanJSON>(regenText);
      if (!parsed.ok) {
        const fallback: PlanJSON = {
          approach: approachText || 'Propose file-aware actionable phases.',
          phases: [
            {
              id: 'p1',
              name: 'Review Current Logic',
              description: `Scan ${filename} to locate key functions and data flow.`,
              hasVerify: true,
            },
            {
              id: 'p2',
              name: 'Harden Edge Cases',
              description: `Add boundary checks and improve error handling in ${filename}.`,
              hasVerify: true,
            },
            {
              id: 'p3',
              name: 'Refactor For Clarity',
              description: `Refactor long methods in ${filename} into smaller helpers.`,
              hasVerify: true,
            },
            {
              id: 'p4',
              name: 'Add Minimal Tests',
              description: `Add lightweight unit tests for critical paths in ${filename}.`,
              hasVerify: true,
            },
          ].slice(0, PHASE_MAX),
        };
        console.log(`[Analyze] Fallback phases=${fallback.phases.length}`);
        return res.json({ response: fallback });
      }
    }

    const plan = parsed.data;
    if (!plan.approach && approachText) plan.approach = approachText;

    // --- Constraints check
    // Normalize model output structure
    if (Array.isArray((plan as any).PHASE_PLAN)) {
    plan.phases = (plan as any).PHASE_PLAN;
    delete (plan as any).PHASE_PLAN;
    }
    const constraintError = violatesConstraints(plan, filename, task);
    if (constraintError) {
      const clipped: PlanJSON = {
        approach:
          plan.approach ||
          approachText ||
          'Phases auto-adjusted to constraints.',
        phases: (plan.phases || []).slice(0, PHASE_MAX),
      };
      while (clipped.phases.length < PHASE_MIN) {
        const i = clipped.phases.length + 1;
        clipped.phases.push({
          id: `p${i}`,
          name: `Refine Implementation ${i}`,
          description: `Refine code and ensure behavior in ${filename} (task: ${task})`,
          hasVerify: true,
        });
      }
      console.log(
        `[Analyze] Adjusted due to constraints: ${constraintError}; phases=${clipped.phases.length}`
      );
      return res.json({ response: clipped });
    }

    console.log(`[Analyze] Parsed phases=${plan.phases?.length ?? 0}`);
    return res.json({ response: plan });
  } catch (error: any) {
    console.error('[Analyze] Error:', error?.message);
    res.status(500).json({ error: error.message });
  }
});

// ----------- CREATE PLAN -----------
app.post('/api/create-plan', async (req: Request, res: Response) => {
  try {
    const { filename, phaseId, phaseName, phaseDescription, task } = req.body;

    if (!OPENAI_API_KEY)
      return res.status(500).json({ error: 'Missing OpenAI key' });

    // 1) Ask the model for a STRICT shape
    const messages: OpenAI.Chat.Completions.ChatCompletionMessageParam[] = [
      {
        role: 'system',
        content: `You will create ${STEP_MIN}-${STEP_MAX} concrete, file-aware steps for a single phase in "${filename}".
Return ONLY a JSON array where each element is an object with exactly these keys:
- "id": string  (short stable id like "s1", "s2", ...)
- "description": string (the actionable step)
- "status": "pending"   (always "pending" initially)
NO markdown, NO prose — just the JSON array.`,
      },
      {
        role: 'user',
        content: `Task: ${task}
Phase: ${phaseName}
Description: ${phaseDescription}`,
      },
    ];

    const completion = await chatJSON(messages, 900);
    const raw = completion.choices?.[0]?.message?.content || '';

    // 2) Parse and NORMALIZE to the strict shape our UI expects
    const parsed = tryParseJSON<any[]>(raw);

    // Helper to coerce any array into [{id, description, status:"pending"}]
    const coerceSteps = (arr: any[]): { id: string; description: string; status: 'pending'|'running'|'done'|'failed' }[] => {
      const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
      const count = clamp(arr.length || 0, STEP_MIN, STEP_MAX);

      return Array.from({ length: count }).map((_, i) => {
        const item = arr[i];
        let description = '';

        if (typeof item === 'string') {
          description = item.trim();
        } else if (item && typeof item === 'object') {
          description =
            (item.description ?? item.desc ?? item.step ?? item.text ?? '').toString().trim();
          // If the model returned a nested structure like { step: { description: "..." } }
          if (!description && item.step && typeof item.step === 'object') {
            description = (item.step.description ?? item.step.text ?? '').toString().trim();
          }
        }

        if (!description) {
          description = `Perform "${phaseName}": refine "${filename}" as per task "${task}".`;
        }

        return {
          id: `s${i + 1}`,
          description,
          status: 'pending',
        };
      });
    };

    if (!parsed.ok || !Array.isArray(parsed.data)) {
      // Model went off-spec → graceful fallback with 3 pending steps
      const fallback = coerceSteps([
        `Break down "${phaseName}" into sub-tasks in ${filename}`,
        `Implement changes in ${filename} for "${phaseName}"`,
        `Sanity-check and prepare for verification in ${filename}`,
      ]);
      return res.json({ plans: fallback, normalized: true, note: 'LLM output normalized (fallback).' });
    }

    const normalized = coerceSteps(parsed.data);
    return res.json({ plans: normalized, normalized: true });
  } catch (error: any) {
    console.error('[CreatePlan] Error:', error?.message);
    res.status(500).json({ error: error.message });
  }
});


// ----------- RUN PLAN -----------
app.post('/api/run-plan', async (req: Request, res: Response) => {
  try {
    const { code, task, phaseName, planDescription, filename } = req.body;
    if (!OPENAI_API_KEY)
      return res.status(500).json({ error: 'Missing OpenAI key' });

    const messages: OpenAI.Chat.Completions.ChatCompletionMessageParam[] = [
      {
        role: 'system',
        content: `Execute the step. Return only JSON.
If code changes → [{"filePath":"${filename}","newContent":"<entire file>"}]
If analysis only → {"analysis":"<summary>","codeModified":false}`,
      },
      {
        role: 'user',
        content: `Task: ${task}\nPhase: ${phaseName}\nStep: ${planDescription}\n\nCode:\n${code}`,
      },
    ];

    const completion = await chatJSON(messages, 1800);
    const text = completion.choices?.[0]?.message?.content || '';
    const parsed = tryParseJSON<any>(text);

    if (!parsed.ok)
      return res.json({ parseError: true, rawOutput: text, note: 'Bad JSON.' });

    const data = parsed.data;
    if (Array.isArray(data)) {
      return res.json({
        result: { analysis: null, codeModified: true, patches: data },
      });
    } else if (data && typeof data === 'object') {
      return res.json({
        result: {
          analysis: data.analysis || '',
          codeModified: !!data.codeModified,
          patches: [],
        },
      });
    } else {
      return res.json({
        parseError: true,
        rawOutput: text,
        note: 'Unexpected JSON structure.',
      });
    }
  } catch (error: any) {
    console.error('[RunPlan] Error:', error?.message);
    res.status(500).json({ error: error.message });
  }
});

// ----------- VERIFY -----------
app.post('/api/verify', async (req: Request, res: Response) => {
  try {
    const { code, phaseName, task, filename } = req.body;
    if (!OPENAI_API_KEY)
      return res.status(500).json({ error: 'Missing OpenAI key' });

    const messages: OpenAI.Chat.Completions.ChatCompletionMessageParam[] = [
      {
        role: 'system',
        content: `Verify completion. Return only JSON:
{ "score": number, "summary": "<short verdict>", "issues": ["..."], "suggestions": ["..."] }`,
      },
      {
        role: 'user',
        content: `Task: ${task}\nPhase: ${phaseName}\nFile: ${filename}\nCode:\n${code}`,
      },
    ];

    const completion = await chatJSON(messages, 700);
    const text = completion.choices?.[0]?.message?.content || '';
    const parsed = tryParseJSON(text);
    if (!parsed.ok)
      return res.json({ parseError: true, rawOutput: text, note: 'Bad JSON.' });
    res.json({ verification: parsed.data });
  } catch (error: any) {
    console.error('[Verify] Error:', error?.message);
    res.status(500).json({ error: error.message });
  }
});

// ---------- Start ----------
const PORT = Number(process.env.PORT) || 4443;
app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
