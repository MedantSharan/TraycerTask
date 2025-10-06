import React, { useState } from 'react';
import { Maximize2, Eye, X } from 'lucide-react';
import { Message, Phase } from '../types';

interface Props {
  messages: Message[];
  phases: Phase[];
  code: string;
  filename: string;
  onMaximize: () => void;
}

const toStringSafe = (v: any): string => {
  if (v === null || v === undefined) return '';
  if (typeof v === 'string') return v;
  try { return JSON.stringify(v); } catch { return String(v); }
};

const tryJSON = (s: string): any | null => {
  const t = (s ?? '').trim();
  if (!t) return null;
  try { return JSON.parse(t); } catch { return null; }
};

const hasPhasesArray = (obj: any): boolean => {
  if (!obj || typeof obj !== 'object') return false;
  if (Array.isArray(obj.phases)) return true;
  if (Array.isArray((obj as any).PHASE_PLAN)) return true;
  return false;
};

const extractPlanPresence = (raw: string): { beforeText: string; planDetected: boolean } => {
  const content = toStringSafe(raw);

  // 1) If contains PHASE_PLAN:, parse JSON after it
  const idx = content.indexOf('PHASE_PLAN:');
  if (idx >= 0) {
    const beforeText = content.slice(0, idx).trim();
    const after = content.slice(idx + 'PHASE_PLAN:'.length).trim();

    // direct parse
    let obj = tryJSON(after);

    // salvage JSON span if needed
    if (!obj) {
      const first = after.indexOf('{');
      const last = after.lastIndexOf('}');
      if (first >= 0 && last > first) {
        obj = tryJSON(after.slice(first, last + 1));
      }
    }

    return { beforeText, planDetected: hasPhasesArray(obj) };
  }

  // 2) If the whole message is JSON, check if it's a plan
  const asObj = tryJSON(content);
  if (asObj && hasPhasesArray(asObj)) {
    return { beforeText: '', planDetected: true };
  }

  // 3) Plain text
  return { beforeText: content, planDetected: false };
};

export const ChatView: React.FC<Props> = ({ messages, phases, code, filename, onMaximize }) => {
  const [showCode, setShowCode] = useState(false);

  return (
    <div className="flex flex-col">
      <div className="flex justify-end mb-4">
        <button
          type="button"
          onClick={() => setShowCode(true)}
          className="btn btn-primary inline-flex items-center gap-2"
        >
          <Eye size={16} aria-hidden />
          <span>View Code</span>
        </button>
      </div>

      <div className="flex-1 overflow-y-auto">
        {messages.map((msg, idx) => {
          const { beforeText, planDetected } = extractPlanPresence(toStringSafe(msg.content ?? ''));
          const isUser = msg.role === 'user';
          const bubbleClasses =
            `inline-block max-w-2xl p-4 rounded-lg ` +
            (isUser ? 'bg-blue-600 text-white' : 'bg-white border shadow-sm');

          return (
            <div key={idx} className={`mb-4 ${isUser ? 'text-right' : 'text-left'}`}>
              {/* Render normal text bubble only if there is non-plan text */}
              {beforeText && (
                <div className={bubbleClasses}>
                  <p className="whitespace-pre-wrap">{beforeText}</p>
                </div>
              )}

              {/* If a plan is detected, show ONLY the success notice + button (no JSON) */}
              {planDetected && (
                <div className="mt-3 inline-block max-w-2xl w-full">
                  <div
                    className={
                      `rounded border p-3 ` +
                      (isUser ? 'border-blue-100 bg-blue-600/10' : 'border-gray-200 bg-gray-50')
                    }
                  >
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-sm font-medium">
                        A complete plan was created successfully. Click below to open the Phase View.
                      </p>
                      <button
                        type="button"
                        onClick={onMaximize}
                        className="btn btn-secondary btn-xs inline-flex items-center gap-1"
                        title="Open Phase View"
                      >
                        <Maximize2 size={14} aria-hidden />
                        Open Phase View
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          );
        })}

        {phases.length > 0 && (
          <div className="mt-6 card card-body">
            <div className="flex justify-between items-center mb-2">
              <h3 className="font-bold text-lg">Phase Plan Created</h3>
              <button
                type="button"
                onClick={onMaximize}
                className="btn btn-secondary inline-flex items-center gap-2"
              >
                <Maximize2 size={16} aria-hidden />
                Open Phase View
              </button>
            </div>
            <p className="text-sm text-gray-600">{phases.length} phases identified</p>
          </div>
        )}
      </div>

      {showCode && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg shadow-xl max-w-4xl w-full max-h-[80vh] flex flex-col">
            <div className="p-4 border-b flex justify-between items-center">
              <h2 className="text-xl font-bold">Current Code: {filename}</h2>
              <button
                type="button"
                onClick={() => setShowCode(false)}
                className="text-gray-500 hover:text-gray-700"
                aria-label="Close code modal"
              >
                <X size={24} />
              </button>
            </div>
            <pre className="flex-1 overflow-auto p-4 bg-gray-50 text-sm font-mono">
{code}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
};
