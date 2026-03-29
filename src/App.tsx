import { useCallback, useEffect, useRef, useState } from 'react';

type Role = 'user' | 'assistant';

export type ChatMessage = { id: string; role: Role; content: string };

const STORAGE_KEY = 'ai-chat-messages';

function loadMessages(): ChatMessage[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (m): m is ChatMessage =>
        typeof m === 'object' &&
        m !== null &&
        'id' in m &&
        'role' in m &&
        'content' in m &&
        (m.role === 'user' || m.role === 'assistant') &&
        typeof m.content === 'string',
    );
  } catch {
    return [];
  }
}

function apiMessages(messages: ChatMessage[]) {
  const system: { role: 'system'; content: string } = {
    role: 'system',
    content:
      'You are a helpful assistant. Answer clearly and concisely.',
  };
  const rest = messages.map((m) => ({
    role: m.role as 'user' | 'assistant',
    content: m.content,
  }));
  return [system, ...rest];
}

export function App() {
  const [messages, setMessages] = useState<ChatMessage[]>(() => loadMessages());
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(messages));
  }, [messages]);

  useEffect(() => {
    listRef.current?.scrollTo({
      top: listRef.current.scrollHeight,
      behavior: 'smooth',
    });
  }, [messages, loading]);

  const send = useCallback(async () => {
    const text = input.trim();
    if (!text || loading) return;

    const userMsg: ChatMessage = {
      id: crypto.randomUUID(),
      role: 'user',
      content: text,
    };
    setInput('');
    setError(null);
    setMessages((prev) => [...prev, userMsg]);
    setLoading(true);

    const historyForApi = [...messages, userMsg];

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: apiMessages(historyForApi) }),
      });

      const payload: unknown = await res.json().catch(() => ({}));

      if (!res.ok) {
        let msg = `Request failed (${res.status})`;
        if (typeof payload === 'object' && payload !== null && 'message' in payload) {
          const raw = (payload as { message: unknown }).message;
          if (typeof raw === 'string') msg = raw;
          else if (Array.isArray(raw) && raw.every((x) => typeof x === 'string')) {
            msg = raw.join(' ');
          }
        }
        throw new Error(msg);
      }

      const content =
        typeof payload === 'object' &&
        payload !== null &&
        'content' in payload &&
        typeof (payload as { content: unknown }).content === 'string'
          ? (payload as { content: string }).content
          : null;

      if (!content) {
        throw new Error('Invalid response from server');
      }

      setMessages((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          role: 'assistant',
          content,
        },
      ]);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong');
      setMessages((prev) => prev.filter((m) => m.id !== userMsg.id));
      setInput(text);
    } finally {
      setLoading(false);
    }
  }, [input, loading, messages]);

  const clearHistory = useCallback(() => {
    setMessages([]);
    localStorage.removeItem(STORAGE_KEY);
    setError(null);
  }, []);

  return (
    <div className="app">
      <header className="header">
        <h1>AI Chat</h1>
        <p className="subtitle">React · NestJS · OpenAI</p>
      </header>

      {error ? (
        <div className="banner error" role="alert">
          <span>{error}</span>
          <button type="button" className="banner-dismiss" onClick={() => setError(null)}>
            Dismiss
          </button>
        </div>
      ) : null}

      <main className="chat-shell">
        <div className="messages" ref={listRef} aria-live="polite">
          {messages.length === 0 ? (
            <p className="empty">Send a message to start the conversation.</p>
          ) : null}
          {messages.map((m) => (
            <div
              key={m.id}
              className={`bubble ${m.role === 'user' ? 'user' : 'assistant'}`}
            >
              <span className="bubble-label">
                {m.role === 'user' ? 'You' : 'Assistant'}
              </span>
              <div className="bubble-text">{m.content}</div>
            </div>
          ))}
          {loading ? (
            <div className="bubble assistant loading-row">
              <span className="bubble-label">Assistant</span>
              <div className="typing" aria-busy="true">
                <span />
                <span />
                <span />
              </div>
            </div>
          ) : null}
        </div>

        <div className="composer">
          <textarea
            className="input"
            placeholder={loading ? 'Waiting for reply…' : 'Message…'}
            value={input}
            disabled={loading}
            rows={3}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void send();
              }
            }}
          />
          <div className="composer-actions">
            <button
              type="button"
              className="secondary"
              onClick={clearHistory}
              disabled={loading || messages.length === 0}
            >
              Clear history
            </button>
            <button
              type="button"
              className="primary"
              onClick={() => void send()}
              disabled={loading || !input.trim()}
            >
              {loading ? 'Sending…' : 'Send'}
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
