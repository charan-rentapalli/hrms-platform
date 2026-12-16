export interface PollOption {
  id: number;
  text: string;
  votes: number;
}

export interface EngagePost {
  id: number;
  kind: "post" | "poll" | "appreciation";
  content: string;
  badge: string | null;
  created_at: string;
  author: { id: number | null; name: string; designation: string | null };
  recipient: { employee_id: number; name: string; designation: string | null } | null;
  poll: { options: PollOption[]; total_votes: number; my_option_id: number | null } | null;
  like_count: number;
  liked_by_me: boolean;
  comment_count: number;
  can_delete: boolean;
}

export interface FeedResponse {
  posts: EngagePost[];
  has_more: boolean;
}

export interface PostComment {
  id: number;
  content: string;
  created_at: string;
  author: { id: number; name: string };
  can_delete: boolean;
}

export interface NewPost {
  kind: "post" | "poll" | "appreciation";
  content: string;
  options?: string[];
  recipient_employee_id?: number;
  badge?: string | null;
}
