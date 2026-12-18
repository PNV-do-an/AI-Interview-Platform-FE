import React, { createContext, useContext } from 'react';
import { useAuthController } from '../controllers/useAuthController';
import { User } from '../models/User.model';
import { LoginRequest, RegisterRequest } from '../models/Api.model';

interface AuthContextType {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  error: string;
  errorStatus: number | null;
  loading: boolean;
  login: (data: LoginRequest, rememberMe?: boolean) => Promise<void>;
  verifyOtp: (code: string, rememberMe?: boolean) => Promise<void>;
  loginWithGoogle: (idToken: string, rememberMe: boolean) => Promise<void>;
  loginWithGithub: (code: string, redirectUri: string, rememberMe: boolean) => Promise<void>;
  loginWithSso: (code: string, redirectUri: string, nonce: string, rememberMe: boolean) => Promise<void>;
  register: (data: RegisterRequest) => Promise<void>;
  logout: (options?: { notice?: string; skipServer?: boolean }) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const controller = useAuthController();

  return (
    <AuthContext.Provider value={controller}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
