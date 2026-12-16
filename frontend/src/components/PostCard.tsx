import { useState } from "react";
import {
  addComment,
  deleteComment,
  deletePost,
  getComments,
  toggleLike,
  votePoll,
} from "../services/EngageApi";
import type { EngagePost, PostComment } from "../types/Engage";
import { initials, timeAgo } from "../utils/time";

interface Props {
  post: EngagePost;
  token: string;
  onChange: (post: EngagePost) => void;
  onDeleted: (id: number) => void;
}

export default function PostCard({ post, token, onChange, onDeleted }: Props) {
  const [showComments, setShowComments] = useState(false);
  const [comments, setComments] = useState<PostComment[]>([]);
  const [commentText, setCommentText] = useState("");
  const [message, setMessage] = useState("");

  async function run(action: () => Promise<void>) {
    setMessage("");
    try {
      await action();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Something went wrong");
    }
  }

  const like = () =>
    run(async () => {
      const result = await toggleLike(token, post.id);
      onChange({ ...post, liked_by_me: result.liked, like_count: result.like_count });
    });

  const vote = (optionId: number) =>
    run(async () => {
      onChange(await votePoll(token, post.id, optionId));
    });

  const remove = () =>
    run(async () => {
      if (!window.confirm("Delete this post?")) return;
      await deletePost(token, post.id);
      onDeleted(post.id);
    });

  const toggleComments = () =>
    run(async () => {
      if (!showComments) setComments(await getComments(token, post.id));
      setShowComments(!showComments);
    });

  const submitComment = () =>
    run(async () => {
      const created = await addComment(token, post.id, commentText);
      setComments((list) => [...list, created]);
      setCommentText("");
      onChange({ ...post, comment_count: post.comment_count + 1 });
    });

  const removeComment = (id: number) =>
    run(async () => {
      await deleteComment(token, id);
      setComments((list) => list.filter((c) => c.id !== id));
      onChange({ ...post, comment_count: Math.max(post.comment_count - 1, 0) });
    });

  return (
    <article className={`post-card ${post.kind === "appreciation" ? "post-appreciation" : ""}`}>
      <div className="post-head">
        <div className="avatar-sm">{initials(post.author.name)}</div>
        <div className="post-author">
          <strong>{post.author.name}</strong>
          <small>
            {post.author.designation ? `${post.author.designation} · ` : ""}
            {timeAgo(post.created_at)}
          </small>
        </div>
        {post.can_delete && (
          <button className="link-button danger" onClick={remove}>
            Delete
          </button>
        )}
      </div>

      {post.kind === "appreciation" && post.recipient && (
        <div className="appreciation-banner">
          🎉 <strong>{post.author.name}</strong> appreciated <strong>{post.recipient.name}</strong>
          {post.badge && <span className="pill pill-orange">{post.badge}</span>}
        </div>
      )}

      {post.kind === "poll" && <span className="pill pill-blue">Poll</span>}
      <p className="post-content">{post.content}</p>

      {post.poll && (
        <div className="poll">
          {post.poll.options.map((option) => {
            const percent =
              post.poll!.total_votes > 0
                ? Math.round((option.votes / post.poll!.total_votes) * 100)
                : 0;
            const mine = post.poll!.my_option_id === option.id;
            return (
              <button
                key={option.id}
                className={`poll-option ${mine ? "poll-mine" : ""}`}
                onClick={() => vote(option.id)}
              >
                <span className="poll-bar" style={{ width: `${percent}%` }} />
                <span className="poll-text">
                  {mine ? "✓ " : ""}
                  {option.text}
                </span>
                <span className="poll-percent">
                  {percent}% · {option.votes}
                </span>
              </button>
            );
          })}
          <small className="muted">
            {post.poll.total_votes} vote{post.poll.total_votes === 1 ? "" : "s"} · you can change
            your vote
          </small>
        </div>
      )}

      {message && <p className="error-message">{message}</p>}

      <div className="post-actions">
        <button className={`link-button ${post.liked_by_me ? "liked" : ""}`} onClick={like}>
          {post.liked_by_me ? "♥" : "♡"} {post.like_count > 0 ? post.like_count : ""} Like
        </button>
        <button className="link-button" onClick={toggleComments}>
          💬 {post.comment_count > 0 ? post.comment_count : ""} Comment
        </button>
      </div>

      {showComments && (
        <div className="comments">
          {comments.map((comment) => (
            <div key={comment.id} className="comment">
              <div className="avatar-sm small">{initials(comment.author.name)}</div>
              <div className="comment-body">
                <strong>{comment.author.name}</strong> <small>{timeAgo(comment.created_at)}</small>
                <p>{comment.content}</p>
              </div>
              {comment.can_delete && (
                <button className="link-button danger" onClick={() => removeComment(comment.id)}>
                  ×
                </button>
              )}
            </div>
          ))}
          <div className="comment-form">
            <input
              value={commentText}
              placeholder="Write a comment…"
              maxLength={1000}
              onChange={(e) => setCommentText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && commentText.trim()) submitComment();
              }}
            />
            <button
              className="primary-button"
              disabled={!commentText.trim()}
              onClick={submitComment}
            >
              Send
            </button>
          </div>
        </div>
      )}
    </article>
  );
}
