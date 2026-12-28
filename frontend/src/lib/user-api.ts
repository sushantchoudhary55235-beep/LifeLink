import { apiFetch } from "./api"

export interface UserProfile {
  id: string
  email: string
  role: string
  first_name: string | null
  last_name: string | null
  phone: string | null
  is_active: boolean
  hospital_id: string | null
}

export async function fetchCurrentUser(): Promise<UserProfile> {
  return apiFetch<UserProfile>("/api/v1/users/me")
}