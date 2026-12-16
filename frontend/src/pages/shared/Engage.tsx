import { useEffect, useState } from "react";
import PostCard from "../../components/PostCard";
import { getDirectory } from "../../services/DirectoryApi";
import { createPost, getEngageMeta, getFeed } from "../../services/EngageApi";
import type { DirectoryPerson } from "../../types/Directory";
import type { EngagePost, NewPost } from "../../types/Engage";

interface Props {
  token: string;
}

type Mode = "post" | "poll" | "appreciation";

function Composer({ token, onPosted }: { token: string; onPosted: () => void }) {
  const [mode, setMode] = useState<Mode>("post");
  const [content, setContent] = useState("");
  const [options, setOptions] = useState(["", ""]);
  const [recipient, setRecipient] = useState("");
  const [badge, setBadge] = useState("");
  const [people, setPeople] = useState<DirectoryPerson[]>([]);
  const [badges, setBadges] = useState<string[]>([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([getDirectory(token), getEngageMeta(token)])
      .then(([directory, meta]) => {
        if (!active) return;
        setPeople(directory);
        setBadges(meta.badges);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [token]);

  async function submit() {
    setBusy(true);
    setMessage("");
    const body: NewPost = { kind: mode, content };
    if (mode === "poll") body.options = options.filter((o) => o.trim());
    if (mode === "appreciation") {
      body.recipient_employee_id = recipient ? Number(recipient) : undefined;
      body.badge = badge || null;
    }
    try {
      await createPost(token, body);
      setContent("");
      setOptions(["", ""]);
      setRecipient("");
      setBadge("");
      onPosted();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not post");
    } finally {
      setBusy(false);
    }
  }

  const placeholder =
    mode === "post"
      ? "Share an update, idea or anything with the company…"
      : mode === "poll"
        ? "Ask a question…"
        : "Say what they did that you appreciated…";

  return (
    <div className="employee-panel">
      <div className="tab-row" style={{ marginTop: 0 }}>
        {(
          [
            ["post", "✍ Post"],
            ["poll", "📊 Poll"],
            ["appreciation", "🎉 Appreciate"],
          ] as [Mode, string][]
        ).map(([id, label]) => (
          <button
            key={id}
            className={mode === id ? "primary-button" : "secondary-button"}
            onClick={() => setMode(id)}
          >
            {label}
          </button>
        ))}
      </div>

      {mode === "appreciation" && (
        <div className="tab-row" style={{ marginTop: 0 }}>
          <select value={recipient} onChange={(e) => setRecipient(e.target.value)}>
            <option value="">Who do you want to appreciate?</option>
            {people.map((person) => (
              <option key={person.id} value={person.id}>
                {person.name}
                {person.designation ? ` · ${person.designation}` : ""}
              </option>
            ))}
          </select>
          <select value={badge} onChange={(e) => setBadge(e.target.value)}>
            <option value="">Choose a badge (optional)</option>
            {badges.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>
        </div>
      )}

      <textarea
        className="composer-input"
        value={content}
        maxLength={2000}
        placeholder={placeholder}
        onChange={(e) => setContent(e.target.value)}
      />

      {mode === "poll" && (
        <div className="poll-editor">
          {options.map((option, index) => (
            <input
              key={index}
              value={option}
              maxLength={100}
              placeholder={`Option ${index + 1}`}
              onChange={(e) =>
                setOptions((list) => list.map((o, i) => (i === index ? e.target.value : o)))
              }
            />
          ))}
          {options.length < 6 && (
            <button className="link-button" onClick={() => setOptions([...options, ""])}>
              + Add option
            </button>
          )}
        </div>
      )}

      {message && <p className="error-message">{message}</p>}

      <div className="form-actions" style={{ marginTop: 12 }}>
        <button className="primary-button" disabled={busy || !content.trim()} onClick={submit}>
          {mode === "appreciation" ? "Send appreciation" : mode === "poll" ? "Post poll" : "Post"}
        </button>
      </div>
    </div>
  );
}

export default function Engage({ token }: Props) {
  const [posts, setPosts] = useState<EngagePost[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [message, setMessage] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    getFeed(token)
      .then((data) => {
        if (!active) return;
        setPosts(data.posts);
        setHasMore(data.has_more);
        setMessage("");
      })
      .catch((error) => {
        if (active) setMessage(error instanceof Error ? error.message : "Could not load the feed");
      });
    return () => {
      active = false;
    };
  }, [token, reloadKey]);

  async function loadMore() {
    try {
      const data = await getFeed(token, posts[posts.length - 1]?.id);
      setPosts((list) => [...list, ...data.posts]);
      setHasMore(data.has_more);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not load more");
    }
  }

  return (
    <section className="content-section">
      <div className="page-header">
        <div>
          <span className="breadcrumb">Workspace / Engage</span>
          <h1>Engage</h1>
          <p>Post updates, run polls and appreciate your colleagues.</p>
        </div>
      </div>

      <div className="feed">
        <Composer token={token} onPosted={() => setReloadKey((key) => key + 1)} />

        {message && <p className="error-message">{message}</p>}

        {posts.map((post) => (
          <PostCard
            key={post.id}
            post={post}
            token={token}
            onChange={(updated) => setPosts((list) => list.map((p) => (p.id === updated.id ? updated : p)))}
            onDeleted={(id) => setPosts((list) => list.filter((p) => p.id !== id))}
          />
        ))}

        {posts.length === 0 && !message && (
          <div className="employee-panel">
            <p className="muted">Nothing here yet. Be the first to post something!</p>
          </div>
        )}

        {hasMore && (
          <button className="secondary-button" onClick={loadMore}>
            Load more
          </button>
        )}
      </div>
    </section>
  );
}
