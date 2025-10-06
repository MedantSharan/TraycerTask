import React, { useMemo, useState } from 'react';
import { Minimize2, Eye, X, GripVertical, Plus, Play, Check } from 'lucide-react';
import { Phase, PhaseStatus } from '../types';

interface Props {
  phases: Phase[];
  code: string;
  filename: string;
  onMinimize: () => void;
  onCreatePlan: (phaseId: string) => void;
  onRunPlan: (phaseId: string, planId: string) => void;
  onVerify: (phaseId: string) => void;
  onSkipVerify: (phaseId: string) => void;
  onAddPhase: (afterIndex: number) => void;
  onReorderPhases: (phases: Phase[]) => void;
}

export const PhaseView: React.FC<Props> = ({
  phases,
  code,
  filename,
  onMinimize,
  onCreatePlan,
  onRunPlan,
  onVerify,
  onSkipVerify,
  onAddPhase,
  onReorderPhases
}) => {
  const [showCode, setShowCode] = useState(false);
  const [expandedPhaseId, setExpandedPhaseId] = useState<string | null>(null);

  const safeText = (v: any): string => {
    if (v === null || v === undefined) return '';
    if (typeof v === 'string') return v;
    try { return JSON.stringify(v, null, 2); } catch { return String(v); }
  };

  // Drag state (use a local shadow list for smoothness)
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [shadowPhases, setShadowPhases] = useState<Phase[] | null>(null);

  const list = useMemo(() => shadowPhases ?? phases, [shadowPhases, phases]);

  const getStatusColor = (status: PhaseStatus) => {
    switch (status) {
      case 'not_started': return 'bg-gray-200 text-gray-700';
      case 'plan_made': return 'bg-blue-200 text-blue-700';
      case 'plan_implemented': return 'bg-yellow-200 text-yellow-700';
      case 'verified': return 'bg-green-200 text-green-700';
      default: return 'bg-gray-200 text-gray-700';
    }
  };

  const getStatusText = (status: PhaseStatus) => {
    switch (status) {
      case 'not_started': return 'Not Started';
      case 'plan_made': return 'Plan Made';
      case 'plan_implemented': return 'Implemented';
      case 'verified': return 'Verified';
      default: return 'Unknown';
    }
  };

  // ---------- Drag & Drop ----------
  const handleDragStart = (index: number) => {
    setDraggedIndex(index);
    setShadowPhases([...phases]); // snapshot to reorder locally
  };

  const handleDragOver = (e: React.DragEvent, overIndex: number) => {
    e.preventDefault();
    if (draggedIndex === null || draggedIndex === overIndex || !shadowPhases) return;

    const next = [...shadowPhases];
    const [item] = next.splice(draggedIndex, 1);
    next.splice(overIndex, 0, item);

    setShadowPhases(next);
    setDraggedIndex(overIndex);
  };

  const handleDragEnd = () => {
    if (shadowPhases) {
      onReorderPhases(shadowPhases);
    }
    setDraggedIndex(null);
    setShadowPhases(null);
  };

  // ---------- UI ----------
  return (
    <div className="flex flex-col">
      <div className="flex justify-end mb-4 gap-3">
        <button
          type="button"
          onClick={() => setShowCode(true)}
          className="btn btn-primary inline-flex items-center gap-2"
        >
          <Eye size={16} aria-hidden />
          View Code
        </button>
        <button
          type="button"
          onClick={onMinimize}
          className="btn btn-ghost inline-flex items-center gap-2"
        >
          <Minimize2 size={16} aria-hidden />
          Back to Chat
        </button>
      </div>

      <div className="flex-1">
        <div className="max-w-4xl mx-auto space-y-4">
          {list.map((phase, index) => {
            const plans = Array.isArray(phase.plans) ? phase.plans : [];
            const isExpanded = expandedPhaseId === phase.id;

            return (
              <div key={phase.id}>
                <div
                  draggable
                  onDragStart={() => handleDragStart(index)}
                  onDragOver={(e) => handleDragOver(e, index)}
                  onDragEnd={handleDragEnd}
                  className="card p-4 cursor-move hover:shadow-md transition-shadow"
                >
                  <div className="flex items-start gap-3">
                    <GripVertical className="text-gray-400 mt-1 flex-shrink-0" size={20} />

                    <div className="flex-1">
                      <div className="flex justify-between items-start mb-2">
                        <div className="pr-4">
                          <h3 className="font-bold text-lg break-words">{safeText(phase.name)}</h3>
                          <p className="text-sm text-gray-600 whitespace-pre-wrap break-words">
                            {safeText(phase.description)}
                          </p>
                        </div>
                        <span className={`badge ${getStatusColor(phase.status)}`}>
                          {getStatusText(phase.status)}
                        </span>
                      </div>

                      <div className="flex flex-wrap gap-2 mt-3">
                        {phase.status === 'not_started' && (
                          <button
                            type="button"
                            onClick={() => onCreatePlan(phase.id)}
                            className="btn btn-primary text-sm"
                          >
                            Create Plan
                          </button>
                        )}

                        {plans.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setExpandedPhaseId(isExpanded ? null : phase.id)}
                            className="btn btn-secondary text-sm"
                          >
                            {isExpanded ? 'Hide Plans' : 'View Plans'}
                          </button>
                        )}

                        {phase.status === 'plan_implemented' && (phase as any).hasVerify && (
                          <>
                            <button
                              type="button"
                              onClick={() => onVerify(phase.id)}
                              className="btn btn-secondary text-sm"
                            >
                              Verify
                            </button>
                            <button
                              type="button"
                              onClick={() => onSkipVerify(phase.id)}
                              className="btn btn-ghost text-sm"
                            >
                              Skip
                            </button>
                          </>
                        )}
                      </div>

                      {isExpanded && plans.length > 0 && (
                        <div className="mt-4 space-y-2 pl-4 border-l-2 border-gray-200">
                          {plans.map((plan) => (
                            <div key={plan.id} className="bg-gray-50 rounded p-3">
                              <div className="flex justify-between items-center gap-3">
                                <p className="text-sm break-words">{safeText((plan as any).description)}</p>
                                <div className="flex items-center gap-2">
                                  {plan.status === 'pending' && (
                                    <button
                                      type="button"
                                      onClick={() => onRunPlan(phase.id, plan.id)}
                                      className="btn btn-primary text-xs px-2 py-1 inline-flex items-center gap-1"
                                    >
                                      <Play size={12} aria-hidden />
                                      Run
                                    </button>
                                  )}
                                  {plan.status === 'running' && (
                                    <span className="text-xs text-blue-600">Running...</span>
                                  )}
                                  {plan.status === 'completed' && (
                                    <Check size={16} className="text-green-600" aria-hidden />
                                  )}
                                  {plan.status === 'failed' && (
                                    <span className="text-xs text-red-600">Failed</span>
                                  )}
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex justify-center my-2">
                  <button
                    type="button"
                    onClick={() => onAddPhase(index)}
                    className="btn btn-ghost text-xs inline-flex items-center gap-1"
                  >
                    <Plus size={14} aria-hidden />
                    Add Phase
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {showCode && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="card max-w-4xl w-full max-h-[80vh] flex flex-col">
            <div className="p-4 border-b flex justify-between items-center">
              <h2 className="text-xl font-bold truncate">Current Code: {filename}</h2>
              <button
                type="button"
                onClick={() => setShowCode(false)}
                className="text-gray-500 hover:text-gray-700"
                aria-label="Close code modal"
              >
                <X size={24} />
              </button>
            </div>
            <pre className="flex-1 overflow-auto p-4 bg-gray-50 text-sm font-mono whitespace-pre">
{code}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
};
