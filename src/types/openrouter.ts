export interface OpenRouterMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
  reasoning_details?: {
    reasoning: string;
    thinking_time?: number;
  };
}

export interface OpenRouterRequest {
  model: string;
  messages: OpenRouterMessage[];
  reasoning?: {
    enabled: boolean;
  };
  temperature?: number;
  max_tokens?: number;
}

export interface OpenRouterChoice {
  message: OpenRouterMessage;
  finish_reason: string;
  index: number;
}

export interface OpenRouterUsage {
  prompt_tokens: number;
  completion_tokens: number;
  total_tokens: number;
}

export interface OpenRouterResponse {
  id: string;
  model: string;
  choices: OpenRouterChoice[];
  usage: OpenRouterUsage;
  created: number;
}

export interface OpenRouterError {
  error: {
    message: string;
    type: string;
    code: string;
  };
}
