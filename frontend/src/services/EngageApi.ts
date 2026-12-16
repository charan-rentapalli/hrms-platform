import { request } from "./http";
import type { NewPost } from "../types/Engage";

export const getEngageMeta = (token: string) => request("/engage/meta", token);

export const getFeed = (token: string, beforeId?: number) =>
  request(`/engage/feed${beforeId ? `?before_id=${beforeId}` : ""}`, token);

export const createPost = (token: string, body: NewPost) =>
  request("/engage/posts", token, { method: "POST", body: JSON.stringify(body) });

export const deletePost = (token: string, id: number) =>
  request(`/engage/posts/${id}`, token, { method: "DELETE" });

export const toggleLike = (token: string, id: number) =>
  request(`/engage/posts/${id}/like`, token, { method: "POST" });

export const votePoll = (token: string, id: number, optionId: number) =>
  request(`/engage/posts/${id}/vote`, token, {
    method: "POST",
    body: JSON.stringify({ option_id: optionId }),
  });

export const getComments = (token: string, id: number) =>
  request(`/engage/posts/${id}/comments`, token);

export const addComment = (token: string, id: number, content: string) =>
  request(`/engage/posts/${id}/comments`, token, {
    method: "POST",
    body: JSON.stringify({ content }),
  });

export const deleteComment = (token: string, id: number) =>
  request(`/engage/comments/${id}`, token, { method: "DELETE" });
