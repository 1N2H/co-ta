import { useRef, useState } from 'react';
import type { Lang } from '../i18n';
import { MicTest } from './MicTest';
import { AiCard } from './AiCard';
import { FAQ, answer, type Faq } from './faq';

const T = {
  vi: {
    title: 'Hướng dẫn & trợ giúp',
    back: '← Menu',
    tutorial: 'Hướng dẫn chơi từng bước',
    tutorialHint: '25 bài ngắn có hoạt cảnh và lời đọc, theo đúng sách luật.',
    start: 'Bắt đầu',
    rules: 'Luật chơi tóm tắt',
    open: 'Mở',
    assistant: 'Trợ lý hỏi đáp',
    assistantHint: 'Hỏi về luật, cách chơi online, tài khoản…',
    placeholder: 'Nhập câu hỏi…',
    ask: 'Hỏi',
    hello: 'Xin chào! Bạn cần hỏi gì về Cờ Ta?',
    unknown: 'Mình chưa trả lời được câu này. Bạn có muốn gửi câu hỏi cho đội ngũ Cờ Ta không?',
    sendIt: 'Gửi câu hỏi này',
    contact: 'Gửi câu hỏi cho đội ngũ',
    contactHint: 'Câu hỏi chưa có lời giải đáp sẽ được ghi lại và trả lời sớm.',
    email: 'Email để nhận trả lời (không bắt buộc)',
    message: 'Câu hỏi của bạn',
    send: 'Gửi',
    sent: 'Đã gửi! Cảm ơn bạn.',
    error: 'Chưa gửi được, thử lại sau.',
    suggestions: 'Câu hỏi thường gặp',
  },
  en: {
    title: 'Help',
    back: '← Menu',
    tutorial: 'Step-by-step tutorial',
    tutorialHint: '25 short lessons with animations and narration, following the rule book.',
    start: 'Start',
    rules: 'Rules summary',
    open: 'Open',
    assistant: 'Ask the assistant',
    assistantHint: 'Rules, online play, your account…',
    placeholder: 'Type a question…',
    ask: 'Ask',
    hello: 'Hi! What would you like to know about Cota?',
    unknown: 'I can’t answer that yet. Would you like to send it to the Cota team?',
    sendIt: 'Send this question',
    contact: 'Ask the team',
    contactHint: 'Unanswered questions are collected and answered soon.',
    email: 'Email for the reply (optional)',
    message: 'Your question',
    send: 'Send',
    sent: 'Sent! Thank you.',
    error: 'Could not send, try again later.',
    suggestions: 'Common questions',
  },
};

type Msg = { from: 'bot' | 'me'; text: string; unknown?: boolean };

export function HelpPage({ lang, onBack, onTutorial, onRules }: { lang: Lang; onBack: () => void; onTutorial: () => void; onRules: () => void }) {
  const t = T[lang];
  const [msgs, setMsgs] = useState<Msg[]>([{ from: 'bot', text: t.hello }]);
  const [q, setQ] = useState('');
  const [text, setText] = useState('');
  const [email, setEmail] = useState('');
  const [state, setState] = useState<'idle' | 'busy' | 'sent' | 'error'>('idle');
  const form = useRef<HTMLDivElement>(null);
  const log = useRef<HTMLDivElement>(null);

  const ask = (question: string, f?: Faq) => {
    const hit = f ?? answer(question);
    setMsgs((m) => [...m, { from: 'me', text: question }, hit ? { from: 'bot', text: hit.a[lang] } : { from: 'bot', text: t.unknown, unknown: true }]);
    setQ('');
    requestAnimationFrame(() => log.current?.scrollTo({ top: log.current.scrollHeight, behavior: 'smooth' }));
  };

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    setState('busy');
    try {
      const { call } = await import('../../firebase/client');
      await call('submitInquiry', { text: text.trim(), email: email.trim(), lang });
      setState('sent');
      setText('');
    } catch {
      setState('error');
    }
  };

  return (
    <div className="online-page help">
      <button className="ghost back" onClick={onBack}>
        {t.back}
      </button>
      <h1>{t.title}</h1>
      <div className="card">
        <h3>{t.tutorial}</h3>
        <p className="muted">{t.tutorialHint}</p>
        <button className="primary" onClick={onTutorial}>
          {t.start}
        </button>
      </div>
      <div className="card">
        <h3>{t.rules}</h3>
        <button onClick={onRules}>{t.open}</button>
      </div>
      <AiCard lang={lang} />
      <MicTest lang={lang} />
      <div className="card">
        <h3>{t.assistant}</h3>
        <p className="muted small">{t.assistantHint}</p>
        <div className="chat-log" ref={log} aria-live="polite">
          {msgs.map((m, i) => (
            <div key={i} className={`bubble ${m.from}`}>
              {m.text}
              {m.unknown && (
                <button
                  className="small"
                  onClick={() => {
                    const lastQ = [...msgs.slice(0, i)].reverse().find((x) => x.from === 'me')?.text ?? '';
                    setText(lastQ);
                    form.current?.scrollIntoView({ behavior: 'smooth' });
                  }}
                >
                  {t.sendIt}
                </button>
              )}
            </div>
          ))}
        </div>
        <form
          className="row"
          onSubmit={(e) => {
            e.preventDefault();
            if (q.trim()) ask(q.trim());
          }}
        >
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t.placeholder} />
          <button className="primary" type="submit">
            {t.ask}
          </button>
        </form>
        <div className="muted small">{t.suggestions}</div>
        <div className="chips">
          {FAQ.slice(0, 8).map((f) => (
            <button key={f.id} className="chip" onClick={() => ask(f.q[lang], f)}>
              {f.q[lang]}
            </button>
          ))}
        </div>
      </div>
      <div className="card" ref={form}>
        <h3>{t.contact}</h3>
        <p className="muted small">{t.contactHint}</p>
        <form onSubmit={send} className="contact">
          <label>
            {t.message}
            <textarea value={text} onChange={(e) => setText(e.target.value)} rows={4} minLength={10} maxLength={2000} required />
          </label>
          <label>
            {t.email}
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <button className="primary" type="submit" disabled={state === 'busy' || text.trim().length < 10}>
            {t.send}
          </button>
          {state === 'sent' && <p className="ok">{t.sent}</p>}
          {state === 'error' && <p className="warn">{t.error}</p>}
        </form>
      </div>
    </div>
  );
}
