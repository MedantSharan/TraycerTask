export type PhaseStatus = 'not_started' | 'plan_made' | 'plan_implemented' | 'verified';
export type PlanStatus = 'pending' | 'running' | 'completed';

export interface Plan {
  id: string;
  description: string;
  status: PlanStatus;
  result?: string;
}

export interface Phase {
  id: string;
  name: string;
  description: string;
  hasVerify: boolean;
  status: PhaseStatus;
  plans: Plan[];
  verification?: string;
}

export interface Message {
  role: 'user' | 'assistant';
  content: string;
}