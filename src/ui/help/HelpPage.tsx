import { Fragment, useEffect, useRef, useState } from 'react';
import type { Lang } from '../i18n';
import { MicTest } from './MicTest';
import { AiCard } from './AiCard';
import { SUGGESTED, answer, faqById, related, type Faq } from './faq';

const T = {
  vi: {
    title: 'Hướng dẫn & trợ giúp',
    back: '← Menu',
    tutorial: 'Hướng dẫn chơi từng bước',
    tutorialHint: 'Mỗi bước một ý ngắn, có hình động, theo đúng thứ tự sách luật.',
    start: 'Bắt đầu',
    rules: 'Luật chơi tóm tắt',
    open: 'Mở',
    assistant: 'Trợ lý hỏi đáp',
    assistantHint: 'Hỏi bằng tiếng Việt (có dấu hay không đều được) hoặc tiếng Anh.',
    placeholder: 'Ví dụ: Ngựa đi thế nào?',
    ask: 'Hỏi',
    hello: 'Xin chào! Bấm một câu hoặc tự gõ câu hỏi nhé.',
    unknown: 'Mình chưa có câu trả lời. Bạn thử hỏi cách khác, hoặc gửi câu này cho đội ngũ Cờ Ta.',
    sendIt: 'Gửi câu hỏi này',
    contact: 'Gửi câu hỏi cho đội ngũ',
    contactHint: 'Câu hỏi chưa có lời giải đáp sẽ được ghi lại và trả lời sớm.',
    email: 'Email để nhận trả lời (không bắt buộc)',
    message: 'Câu hỏi của bạn',
    send: 'Gửi',
    sent: 'Đã gửi! Cảm ơn bạn.',
    error: 'Chưa gửi được, thử lại sau.',
    next: 'Hỏi tiếp:',
    show: 'Xem trên bàn cờ',
  },
  en: {
    title: 'Help',
    back: '← Menu',
    tutorial: 'Step-by-step tutorial',
    tutorialHint: 'One short, animated idea at a time, in the order of the rule book.',
    start: 'Start',
    rules: 'Rules summary',
    open: 'Open',
    assistant: 'Ask the assistant',
    assistantHint: 'Ask in your own words, in English or Vietnamese.',
    placeholder: 'e.g. How does the Horse move?',
    ask: 'Ask',
    hello: 'Hi! Tap a question or type your own.',
    unknown: 'I don’t have an answer to that. Try other words, or send it to the Cota team.',
    sendIt: 'Send this question',
    contact: 'Ask the team',
    contactHint: 'Unanswered questions are collected and answered soon.',
    email: 'Email for the reply (optional)',
    message: 'Your question',
    send: 'Send',
    sent: 'Sent! Thank you.',
    error: 'Could not send, try again later.',
    next: 'Ask next:',
    show: 'See it on the board',
  },
};

/** A question, its answer (null: none found) and what to offer next. */
interface Msg {
  question: string;
  faq: Faq | null;
  next: Faq[];
}

/** The conversation, kept while a lesson the assistant pointed to is open. */
let kept: Msg[] = [];

interface Props {
  lang: Lang;
  /** Back from such a lesson. */
  resume?: boolean;
  onBack: () => void;
  onTutorial: (lesson?: string) => void;
  onRules: () => void;
}

export function HelpPage({ lang, resume, onBack, onTutorial, onRules }: Props) {
  const t = T[lang];
  const [msgs, setMsgs] = useState<Msg[]>(() => (resume ? kept : []));
  const [q, setQ] = useState('');
  const [text, setText] = useState('');
  const [email, setEmail] = useState('');
  const [state, setState] = useState<'idle' | 'busy' | 'sent' | 'error'>('idle');
  const form = useRef<HTMLDivElement>(null);
  const chat = useRef<HTMLDivElement>(null);
  const log = useRef<HTMLDivElement>(null);

  useEffect(() => {
    kept = msgs;
    // Show the newest question at the top of the conversation, with its answer below.
    const asked = log.current?.querySelectorAll<HTMLElement>('.bubble.me');
    const last = asked?.[asked.length - 1];
    if (last) log.current?.scrollTo({ top: last.offsetTop - log.current.offsetTop - 4, behavior: 'smooth' });
  }, [msgs]);
  useEffect(() => {
    if (resume) chat.current?.scrollIntoView();
  }, [resume]);

  const ask = (m: Msg) => {
    setMsgs((all) => [...all, m]);
    setQ('');
  };
  const chips = (list: Faq[]) => (
    <div className="chips">
      {list.map((f) => (
        <button key={f.id} className="chip" onClick={() => ask({ question: f.q[lang], faq: f, next: related(f) })}>
          {f.q[lang]}
        </button>
      ))}
    </div>
  );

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
        <button className="primary" onClick={() => onTutorial()}>
          {t.start}
        </button>
      </div>
      <div className="card">
        <h3>{t.rules}</h3>
        <button onClick={onRules}>{t.open}</button>
      </div>
      <div className="card" ref={chat}>
        <h3>{t.assistant}</h3>
        <p className="muted small">{t.assistantHint}</p>
        <div className="chat-log" ref={log} aria-live="polite">
          <div className="bubble bot">
            {t.hello}
            {SUGGESTED.map((s) => (
              <div key={s.title.en}>
                <div className="muted small">{s.title[lang]}</div>
                {chips(s.ids.flatMap((id) => faqById(id) ?? []))}
              </div>
            ))}
          </div>
          {msgs.map((m, i) => (
            <Fragment key={i}>
              <div className="bubble me">{m.question}</div>
              <div className="bubble bot">
                {m.faq ? m.faq.a[lang] : t.unknown}
                {m.faq?.lesson && (
                  <button className="small" onClick={() => onTutorial(m.faq?.lesson)}>
                    ▶ {t.show}
                  </button>
                )}
                {!m.faq && (
                  <button
                    className="small"
                    onClick={() => {
                      setText(m.question);
                      form.current?.scrollIntoView({ behavior: 'smooth' });
                    }}
                  >
                    {t.sendIt}
                  </button>
                )}
                {i === msgs.length - 1 && m.next.length > 0 && (
                  <>
                    <div className="muted small">{t.next}</div>
                    {chips(m.next)}
                  </>
                )}
              </div>
            </Fragment>
          ))}
        </div>
        <form
          className="row ask"
          onSubmit={(e) => {
            e.preventDefault();
            if (q.trim()) ask({ question: q.trim(), ...answer(q) });
          }}
        >
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t.placeholder} aria-label={t.placeholder} maxLength={300} enterKeyHint="send" />
          <button className="primary" type="submit">
            {t.ask}
          </button>
        </form>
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
      <MicTest lang={lang} />
      <AiCard lang={lang} />
    </div>
  );
}
