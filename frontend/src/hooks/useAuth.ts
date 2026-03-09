'use client';
import { createContext, useContext } from 'react';

export interface AuthUser {
  id: string;
  name: string;
  role: string;
  deptId: string;
}

export const AuthContext = createContext<AuthUser | null>(null);

export function useAuth(): AuthUser | null {
  return useContext(AuthContext);
}
