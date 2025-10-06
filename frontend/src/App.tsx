import React, { useState } from 'react';
import { UploadView } from './components/UploadView';
import { ChatView } from './components/ChatView';
import { PhaseView } from './components/PhaseView';
import { Phase, Message } from './types';

type View = 'upload' | 'chat' | 'phases';

const App: React.FC = () => {
  const [view, setView] = useState<View>('upload');
  const [file, setFile] = useState<File | null>(null);
  const [code, setCode] = useState('');
  const [task, setTask] = useState('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [phases, setPhases] = useState<Phase[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  // ---------------- START WORKFLOW ----------------
  const handleStart = async (uploadedFile: File, fileCode: string, userTask: string) => {
    setFile(uploadedFile);
    setCode(fileCode);
    setTask(userTask);
    setView('chat');
    setIsLoading(true);

    const userMessage: Message = {
      role: 'user',
      content: `I have uploaded ${uploadedFile.name}. Task: ${userTask}`,
    };
    setMessages([userMessage]);

    try {
      const response = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: fileCode,
          filename: uploadedFile.name,
          task: userTask,
        }),
      });

      const data = await response.json();
      if (data.error) throw new Error(data.error);

      console.log('[Analyze Response]', data);

      const assistantMessage: Message = {
        role: 'assistant',
        content:
          typeof data.response === 'string'
            ? data.response
            : JSON.stringify(data.response, null, 2),
      };
      setMessages(prev => [...prev, assistantMessage]);

      // proper backend response
      if (data.response && Array.isArray(data.response.phases)) {
        const initialPhases: Phase[] = data.response.phases.map((p: any, i: number) => ({
          id: p.id || `p${i + 1}`,
          name: p.name,
          description: p.description,
          hasVerify: !!p.hasVerify,
          status: 'not_started' as const,
          plans: [],
        }));
        setPhases(initialPhases);
      } else {
        console.error('Unexpected analyze response:', data);
        setPhases([
          {
            id: 'p1',
            name: 'Review Code',
            description: 'Examine code structure and syntax',
            hasVerify: true,
            status: 'not_started',
            plans: [],
          },
          {
            id: 'p2',
            name: 'Find Issues',
            description: 'Identify potential bugs or logic errors',
            hasVerify: true,
            status: 'not_started',
            plans: [],
          },
          {
            id: 'p3',
            name: 'Optimize Code',
            description: 'Improve clarity, performance, and maintainability',
            hasVerify: true,
            status: 'not_started',
            plans: [],
          },
        ]);
      }
    } catch (error: any) {
      console.error('Error analyzing code:', error);
      setMessages(prev => [
        ...prev,
        { role: 'assistant', content: `Error during analysis: ${error.message}` },
      ]);
    }

    setIsLoading(false);
  };

  // ---------------- CREATE PLAN ----------------
  const handleCreatePlan = async (phaseId: string) => {
    const phase = phases.find(p => p.id === phaseId);
    if (!phase) return;
    setIsLoading(true);

    try {
      const response = await fetch('/api/create-plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          filename: file?.name,
          phaseId,
          phaseName: phase.name,
          phaseDescription: phase.description,
          task,
        }),
      });

      const data = await response.json();
      if (data.error) throw new Error(data.error);

      if (Array.isArray(data.plans)) {
        setPhases(prev =>
          prev.map(p =>
            p.id === phaseId ? { ...p, plans: data.plans, status: 'plan_made' } : p
          )
        );
      } else {
        console.error('Unexpected create-plan response:', data);
      }
    } catch (error: any) {
      console.error('Error creating plan:', error);
      // fallback single plan
      setPhases(prev =>
        prev.map(p =>
          p.id === phaseId
            ? {
                ...p,
                plans: [{ id: `${phaseId}-fallback`, description: 'Execute phase tasks', status: 'pending' }],
                status: 'plan_made',
              }
            : p
        )
      );
    }

    setIsLoading(false);
  };

  // ---------------- RUN PLAN ----------------
  const handleRunPlan = async (phaseId: string, planId: string) => {
    const phase = phases.find(p => p.id === phaseId);
    const plan = phase?.plans.find(p => p.id === planId);
    if (!phase || !plan) return;

    // mark as running
    setPhases(prev =>
      prev.map(p =>
        p.id === phaseId
          ? { ...p, plans: p.plans.map(pl => (pl.id === planId ? { ...pl, status: 'running' } : pl)) }
          : p
      )
    );

    try {
      const response = await fetch('/api/run-plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code,
          task,
          phaseName: phase.name,
          planDescription: plan.description,
          filename: file?.name,
        }),
      });

      const data = await response.json();
      if (data.error) throw new Error(data.error);

      const result = data.result;
      if (result?.codeModified && result.patches?.length > 0) {
        setCode(result.patches[0].newContent);
      }

      // mark complete
      setPhases(prev =>
        prev.map(p =>
          p.id === phaseId
            ? {
                ...p,
                plans: p.plans.map(pl =>
                  pl.id === planId ? { ...pl, status: 'completed', result } : pl
                ),
              }
            : p
        )
      );

      // if all plans done
      const allDone = (phase.plans || []).every(pl => pl.status === 'completed' || pl.id === planId);
      if (allDone) {
        setPhases(prev =>
          prev.map(p => (p.id === phaseId ? { ...p, status: 'plan_implemented' } : p))
        );
      }
    } catch (error: any) {
      console.error('Error running plan:', error);
      setPhases(prev =>
        prev.map(p =>
          p.id === phaseId
            ? {
                ...p,
                plans: p.plans.map(pl =>
                  pl.id === planId ? { ...pl, status: 'failed' } : pl
                ),
              }
            : p
        )
      );
    }
  };

  // ---------------- VERIFY PHASE ----------------
  const handleVerify = async (phaseId: string) => {
    const phase = phases.find(p => p.id === phaseId);
    if (!phase) return;

    try {
      const response = await fetch('/api/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code,
          phaseName: phase.name,
          task,
          filename: file?.name,
        }),
      });

      const data = await response.json();
      if (data.error) throw new Error(data.error);

      setPhases(prev =>
        prev.map(p =>
          p.id === phaseId
            ? { ...p, status: 'verified', verification: data.verification }
            : p
        )
      );
    } catch (error: any) {
      console.error('Error verifying phase:', error);
      setPhases(prev =>
        prev.map(p => (p.id === phaseId ? { ...p, status: 'verified' } : p))
      );
    }
  };

  const handleSkipVerify = (phaseId: string) => {
    setPhases(prev =>
      prev.map(p => (p.id === phaseId ? { ...p, status: 'verified' } : p))
    );
  };

  const handleAddPhase = (afterIndex: number) => {
    const newPhase: Phase = {
      id: `p${Date.now()}`,
      name: 'New Phase',
      description: 'Custom phase description',
      hasVerify: true,
      status: 'not_started',
      plans: [],
    };
    const newPhases = [...phases];
    newPhases.splice(afterIndex + 1, 0, newPhase);
    setPhases(newPhases);
  };

  const handleReorderPhases = (newPhases: Phase[]) => {
    setPhases(newPhases);
  };

  // ---------------- VIEW SWITCHING ----------------
  if (view === 'upload') {
    return (
      <div className="min-h-screen">
        <header className="border-b p-5">
          <h1 className="text-2xl font-bold text-center text-white">AI Code Assistant</h1>
        </header>
        <main className="container mx-auto py-8">
          <UploadView onStart={handleStart} />
        </main>
      </div>
    );
  }

  if (view === 'chat') {
    return (
      <div className="min-h-screen">
        <header className="border-b p-5">
          <h1 className="text-2xl font-bold text-center text-white">AI Code Assistant</h1>
        </header>
        <main className="container mx-auto py-8">
          <ChatView
            messages={messages}
            phases={phases}
            code={code}
            filename={file?.name || ''}
            onMaximize={() => setView('phases')}
          />
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen">
      <header className="border-b p-5">
        <h1 className="text-2xl font-bold text-center text-white">AI Code Assistant</h1>
      </header>
      <main className="container mx-auto py-8">
        <PhaseView
          phases={phases}
          code={code}
          filename={file?.name || ''}
          onMinimize={() => setView('chat')}
          onCreatePlan={handleCreatePlan}
          onRunPlan={handleRunPlan}
          onVerify={handleVerify}
          onSkipVerify={handleSkipVerify}
          onAddPhase={handleAddPhase}
          onReorderPhases={handleReorderPhases}
        />
      </main>
    </div>
  );
};

export default App;
