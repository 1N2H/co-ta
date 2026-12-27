import { useEffect, useRef, useState } from 'react';
import { collection, doc, getDoc, limit, limitToLast, onSnapshot, orderBy, query } from 'firebase/firestore';
import { call, errorCode, fb } from '../../firebase/client';
import { NEWS_SECTIONS, isStaff } from '../../online/community';
import type { UserProfile } from '../../online/protocol';
import type { Lang } from '../i18n';
import { Avatar } from './Avatar';
import { cErr, type CommunityStrings } from './communityStrings';
import { errorText, type OnlineStrings } from './strings';
import { useAllowance, useBlocked, useChats, useFans, useFollowing, useFriends, useRequests, type Chat, type Person } from './useCommunity';

export type CommunityTab = 'friends' | 'chats' | 'news';

interface Props {
  uid: string;
  profile: UserProfile & { role?: string };
  lang: Lang;
  c: CommunityStrings;
  s: OnlineStrings;
  tab: CommunityTab;
  setTab: (t: CommunityTab) => void;
  chatWith: string | null;
  setChatWith: (uid: string | null) => void;
  onProfile: (uid: string) => void;
}

const fail = (c: CommunityStrings, s: OnlineStrings) => (e: unknown) => cErr(c, (code) => errorText(s, code), errorCode(e));

export function CommunityPage(p: Props) {
  const { c, tab, setTab } = p;
  return (
    <>
      <nav className="tabs sub-tabs">
        {(['friends', 'chats', 'news'] as const).map((k) => (
          <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>
            {c.sub[k]}
          </button>
        ))}
      </nav>
      {tab === 'friends' && <Friends {...p} />}
      {tab === 'chats' && (p.chatWith ? <ChatView {...p} other={p.chatWith} onBack={() => p.setChatWith(null)} /> : <Chats {...p} />)}
      {tab === 'news' && <News {...p} />}
    </>
  );
}

// ---------------------------------------------------------------------------
// Friends, following, fans, requests
// ---------------------------------------------------------------------------

function Friends({ uid, c, s, onProfile, setTab, setChatWith }: Props) {
  const friends = useFriends(uid);
  const following = useFollowing(uid);
  const fans = useFans(uid);
  const blocked = useBlocked(uid);
  const { incoming } = useRequests(uid);
  const left = useAllowance(uid);
  const [err, setErr] = useState<string | null>(null);
  const [nick, setNick] = useState<{ uid: string; kind: 'friend' | 'fan'; value: string } | null>(null);

  const run = (p: Promise<unknown>) => {
    setErr(null);
    p.catch((e) => setErr(fail(c, s)(e)));
  };

  const list = (people: Person[], kind: 'friend' | 'fan' | 'none') =>
    people.length === 0 ? (
      <p className="muted">{c.none}</p>
    ) : (
      <ul className="people">
        {people.map((x) => (
          <li key={x.uid}>
            <button className="linkish" onClick={() => onProfile(x.uid)}>
              {x.nickname ? `${x.nickname} (${x.name})` : x.name}
            </button>
            <span className="acts">
              {kind === 'friend' && (
                <button
                  className="small"
                  onClick={() => {
                    setChatWith(x.uid);
                    setTab('chats');
                  }}
                >
                  {c.message}
                </button>
              )}
              {kind !== 'none' && (
                <button className="small ghost" onClick={() => setNick({ uid: x.uid, kind, value: x.nickname ?? '' })}>
                  ✎
                </button>
              )}
            </span>
          </li>
        ))}
      </ul>
    );

  return (
    <>
      <p className="allowance">{c.allowance(left.friend, left.fan, left.chat, left.comment)}</p>
      {err && <p className="warn card">{err}</p>}
      {incoming.length > 0 && (
        <div className="card">
          <h3>{c.requests}</h3>
          <ul className="people">
            {incoming.map((r) => (
              <li key={r.id}>
                <button className="linkish" onClick={() => onProfile(r.from)}>
                  {r.fromName}
                </button>
                <span className="acts">
                  <button className="small primary" onClick={() => run(call('answerFriend', { from: r.from, accept: true }))}>
                    {c.accept}
                  </button>
                  <button className="small" onClick={() => run(call('answerFriend', { from: r.from, accept: false }))}>
                    {c.decline}
                  </button>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {nick && (
        <div className="card">
          <h3>{c.setNickname}</h3>
          <form
            className="row"
            onSubmit={(e) => {
              e.preventDefault();
              run(call('setNickname', { uid: nick.uid, kind: nick.kind, nickname: nick.value }).then(() => setNick(null)));
            }}
          >
            <input value={nick.value} maxLength={20} onChange={(e) => setNick({ ...nick, value: e.target.value })} placeholder={c.nickname} />
            <button className="primary" type="submit">
              {c.save}
            </button>
            <button type="button" onClick={() => setNick(null)}>
              {c.cancel}
            </button>
          </form>
        </div>
      )}
      <div className="card">
        <h3>
          {c.friends} ({friends.length})
        </h3>
        {list(friends, 'friend')}
      </div>
      <div className="card">
        <h3>
          {c.following} ({following.length})
        </h3>
        {list(following, 'fan')}
      </div>
      <div className="card">
        <h3>
          {c.fans} ({fans.length})
        </h3>
        {list(fans, 'none')}
      </div>
      {blocked.length > 0 && (
        <div className="card">
          <h3>
            {c.blockedList} ({blocked.length})
          </h3>
          <ul className="people">
            {blocked.map((x) => (
              <li key={x.uid}>
                <span>{x.name}</span>
                <button className="small" onClick={() => run(call('block', { uid: x.uid, block: false }))}>
                  {c.unblock}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// Messages
// ---------------------------------------------------------------------------

function Chats({ uid, lang, c, setChatWith }: Props) {
  const blocked = new Set(useBlocked(uid).map((b) => b.uid));
  const chats = useChats(uid).filter((ch) => !ch.members.some((m) => blocked.has(m)));
  const left = useAllowance(uid);
  return (
    <div className="card">
      <h3>{c.chats}</h3>
      <p className="muted small">{c.chatsLeft(left.chat)}</p>
      {chats.length === 0 && <p className="muted">{c.noChats}</p>}
      <ul className="chat-list">
        {chats.map((ch: Chat) => {
          const other = ch.members.find((m) => m !== uid) ?? uid;
          const unread = ch.unread?.[uid] ?? 0;
          return (
            <li key={ch.id}>
              <button onClick={() => setChatWith(other)}>
                <Avatar id={ch.avatars?.[other] ?? undefined} size={36} />
                <span className="chat-main">
                  <b>{ch.names[other]}</b>
                  <span className="muted small">
                    {ch.lastFrom === uid ? '↩ ' : ''}
                    {ch.lastText}
                  </span>
                </span>
                <span className="muted small">{new Date(ch.lastAt).toLocaleTimeString(lang, { hour: '2-digit', minute: '2-digit' })}</span>
                {unread > 0 && <span className="badge">{unread}</span>}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

interface Msg {
  id: string;
  from: string;
  text: string;
  at: number;
}

function ChatView({ uid, lang, c, s, other, onBack, onProfile }: Props & { other: string; onBack: () => void }) {
  const chatId = uid < other ? `${uid}_${other}` : `${other}_${uid}`;
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [name, setName] = useState('…');
  const [text, setText] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    getDoc(doc(fb().db, 'users', other))
      .then((d) => setName((d.data() as UserProfile | undefined)?.username ?? '?'))
      .catch(() => {});
    const off = onSnapshot(
      query(collection(fb().db, 'chats', chatId, 'messages'), orderBy('at', 'asc'), limitToLast(200)),
      (snap) => {
        setMsgs(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Msg, 'id'>) })));
        call('markChatRead', { chatId }).catch(() => {});
      },
      () => setMsgs([]),
    );
    return off;
  }, [chatId, other]);

  useEffect(() => {
    // Braces matter: newer browsers return a Promise from scrollIntoView.
    end.current?.scrollIntoView({ block: 'end' });
  }, [msgs.length]);

  const send = (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    setBusy(true);
    setErr(null);
    call('sendMessage', { to: other, text })
      .then(() => setText(''))
      .catch((x) => setErr(fail(c, s)(x)))
      .finally(() => setBusy(false));
  };

  return (
    <div className="card chat">
      <div className="row chat-head">
        <button className="ghost" onClick={onBack}>
          {c.back}
        </button>
        <button className="linkish" onClick={() => onProfile(other)}>
          {name}
        </button>
      </div>
      <div className="chat-log messages">
        {msgs.map((m) => (
          <div key={m.id} className={`bubble ${m.from === uid ? 'me' : 'bot'}`} title={new Date(m.at).toLocaleString(lang)}>
            {m.text}
          </div>
        ))}
        <div ref={end} />
      </div>
      <form className="row" onSubmit={send}>
        <input value={text} onChange={(e) => setText(e.target.value)} maxLength={500} placeholder={c.typeMessage} />
        <button className="primary" type="submit" disabled={busy || !text.trim()}>
          {c.send}
        </button>
      </form>
      {err && <p className="warn">{err}</p>}
    </div>
  );
}

// ---------------------------------------------------------------------------
// News & articles
// ---------------------------------------------------------------------------

interface Article {
  id: string;
  title: string;
  body: string;
  section: string;
  pinned: boolean;
  authorName: string;
  authorRole?: string;
  poll: { question: string; options: { text: string; votes: number }[] } | null;
  comments: number;
  createdAt: number;
}

function News(p: Props) {
  const { c, profile } = p;
  const [items, setItems] = useState<Article[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [writing, setWriting] = useState(false);
  useEffect(
    () =>
      onSnapshot(
        query(collection(fb().db, 'news'), orderBy('createdAt', 'desc'), limit(30)),
        (snap) => setItems(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Article, 'id'>) })).sort((a, b) => Number(b.pinned) - Number(a.pinned))),
        () => setItems([]),
      ),
    [],
  );
  const article = items.find((a) => a.id === open);
  if (article) return <ArticleView {...p} a={article} onBack={() => setOpen(null)} />;
  return (
    <>
      {isStaff(profile.role) && !writing && (
        <button className="primary" onClick={() => setWriting(true)}>
          {c.write}
        </button>
      )}
      {writing && <Editor {...p} onDone={() => setWriting(false)} />}
      <div className="card">
        <h3>{c.news}</h3>
        {items.length === 0 && <p className="muted">{c.noNews}</p>}
        <ul className="news-list">
          {items.map((a) => (
            <li key={a.id}>
              <button onClick={() => setOpen(a.id)}>
                <span className="news-meta muted small">
                  {a.pinned ? `${c.pinned} · ` : ''}
                  {c.sections[a.section] ?? a.section} · {new Date(a.createdAt).toLocaleDateString(p.lang)}
                </span>
                <b>{a.title}</b>
                <span className="muted small">
                  {a.authorName}
                  {a.authorRole ? ` · ${c.staff[a.authorRole]}` : ''} · {c.comments} ({a.comments})
                  {a.poll ? ' · 📊' : ''}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}

interface Comment {
  id: string;
  uid: string;
  name: string;
  avatar?: string | null;
  text: string;
  at: number;
}

function ArticleView({ uid, lang, c, s, a, onBack, onProfile }: Props & { a: Article; onBack: () => void }) {
  const [comments, setComments] = useState<Comment[]>([]);
  const [myVote, setMyVote] = useState<number | null>(null);
  const [text, setText] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const left = useAllowance(uid);
  const blocked = new Set(useBlocked(uid).map((b) => b.uid));
  useEffect(() => {
    const off = onSnapshot(
      query(collection(fb().db, 'news', a.id, 'comments'), orderBy('at', 'asc'), limitToLast(200)),
      (snap) => setComments(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Comment, 'id'>) }))),
      () => setComments([]),
    );
    const offVote = onSnapshot(
      doc(fb().db, 'news', a.id, 'votes', uid),
      (d) => setMyVote(d.exists() ? (d.data().option as number) : null),
      () => {},
    );
    return () => {
      off();
      offVote();
    };
  }, [a.id, uid]);
  const total = a.poll?.options.reduce((x, o) => x + o.votes, 0) ?? 0;
  return (
    <div className="card article">
      <button className="ghost back" onClick={onBack}>
        {c.back}
      </button>
      <span className="muted small">
        {c.sections[a.section] ?? a.section} · {new Date(a.createdAt).toLocaleDateString(lang)} · {a.authorName}
        {a.authorRole ? ` (${c.staff[a.authorRole]})` : ''}
      </span>
      <h2>{a.title}</h2>
      <div className="article-body">{a.body}</div>
      {a.poll && (
        <div className="poll">
          <b>{a.poll.question}</b>
          {a.poll.options.map((o, i) => {
            const pct = total ? Math.round((100 * o.votes) / total) : 0;
            return (
              <button
                key={i}
                className={`poll-opt ${myVote === i ? 'mine' : ''}`}
                disabled={myVote !== null}
                onClick={() => call('voteNews', { newsId: a.id, option: i }).catch((e) => setErr(fail(c, s)(e)))}
              >
                <span className="bar" style={{ width: myVote !== null ? `${pct}%` : 0 }} />
                <span className="label">{o.text}</span>
                {myVote !== null && <span className="pct">{pct}%</span>}
              </button>
            );
          })}
          <span className="muted small">{myVote !== null ? `${c.voted} · ${c.votes(total)}` : c.votes(total)}</span>
        </div>
      )}
      <h3>
        {c.comments} ({a.comments})
      </h3>
      <ul className="comments">
        {comments.filter((m) => !blocked.has(m.uid)).map((m) => (
          <li key={m.id}>
            <Avatar id={m.avatar ?? undefined} size={28} />
            <div>
              <button className="linkish" onClick={() => onProfile(m.uid)}>
                {m.name}
              </button>{' '}
              <span className="muted small">{new Date(m.at).toLocaleString(lang)}</span>
              <div>{m.text}</div>
            </div>
          </li>
        ))}
      </ul>
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          setErr(null);
          call('commentNews', { newsId: a.id, text })
            .then(() => setText(''))
            .catch((x) => setErr(fail(c, s)(x)));
        }}
      >
        <input value={text} maxLength={500} onChange={(e) => setText(e.target.value)} placeholder={c.addComment} />
        <button className="primary" type="submit" disabled={!text.trim()}>
          {c.comment}
        </button>
      </form>
      <span className="muted small">{c.commentsLeft(left.comment)}</span>
      {err && <p className="warn">{err}</p>}
    </div>
  );
}

function Editor({ c, s, onDone }: Props & { onDone: () => void }) {
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [section, setSection] = useState('news');
  const [question, setQuestion] = useState('');
  const [options, setOptions] = useState('');
  const [err, setErr] = useState<string | null>(null);
  return (
    <form
      className="card editor"
      onSubmit={(e) => {
        e.preventDefault();
        const poll = question.trim() ? { question, options: options.split('\n').map((x) => x.trim()).filter(Boolean) } : undefined;
        call('postNews', { title, body, section, poll })
          .then(onDone)
          .catch((x) => setErr(fail(c, s)(x)));
      }}
    >
      <h3>{c.write}</h3>
      <label>
        {c.title}
        <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} required />
      </label>
      <label>
        {c.section}
        <select value={section} onChange={(e) => setSection(e.target.value)}>
          {NEWS_SECTIONS.map((k) => (
            <option key={k} value={k}>
              {c.sections[k]}
            </option>
          ))}
        </select>
      </label>
      <label>
        {c.body}
        <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={6} maxLength={5000} required />
      </label>
      <label>
        {c.pollQ}
        <input value={question} onChange={(e) => setQuestion(e.target.value)} maxLength={200} />
      </label>
      {question.trim() && (
        <label>
          {c.pollOptions}
          <textarea value={options} onChange={(e) => setOptions(e.target.value)} rows={3} />
        </label>
      )}
      {err && <p className="warn">{err}</p>}
      <div className="row">
        <button type="button" onClick={onDone}>
          {c.cancel}
        </button>
        <button className="primary" type="submit">
          {c.publish}
        </button>
      </div>
    </form>
  );
}
