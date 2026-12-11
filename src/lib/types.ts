export type Role = "admin" | "mentor" | "student";
export type UserStatus = "pending" | "active" | "inactive";
export type BatchStatus = "draft" | "open" | "running" | "closed";
export type EnrollmentStatus = "requested" | "approved" | "rejected" | "removed";

export interface Profile {
  id: string;
  email: string;
  name: string | null;
  phone: string | null;
  role: Role;
  github_profile: string | null;
  repo_url: string | null;
  time_zone: string | null;
  status: UserStatus;
}

export interface Track {
  id: string;
  name: string;
  description: string | null;
}

export interface Batch {
  id: string;
  track_id: string;
  name: string;
  description: string | null;
  start_date: string;
  end_date: string;
  days: number[];
  start_time_ist: string;
  duration_min: number;
  capacity: number;
  status: BatchStatus;
  zoom_link: string | null;
  zoom_meeting_id: string | null;
  drive_folder_id: string | null;
  present_threshold: number;
}
