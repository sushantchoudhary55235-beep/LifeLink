export type UserRole =
  | "DISPATCHER"
  | "EMT"
  | "HOSPITAL_STAFF"
  | "ADMIN"
  | "SYSTEM"

export interface User {
  id: string
  email: string
  role: UserRole
  first_name?: string
  last_name?: string
  hospital_id?: string
  is_active: boolean
}

export interface AuthTokens {
  access_token: string
  refresh_token?: string
  token_type: string
  expires_in: number
}

export interface LoginCredentials {
  email: string
  password: string
  role?: UserRole
}

export interface RegisterData {
  email: string
  password: string
  first_name: string
  last_name: string
  phone?: string
  role: UserRole
  hospital_id?: string
}
