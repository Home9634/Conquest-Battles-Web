export interface PublicUser {
  id: string;
  username: string;
  swords: number;
  sparks: number;
  wins: number;
  losses: number;
  createdAt: string;
}

export interface AuthResponse {
  token: string;
  user: PublicUser;
}