import {
    createContext,
    useContext,
    useEffect,
    useState,
    type ReactNode,
} from 'react';

import { ApiError } from '../../api/client';
import {
    getCurrentUser,
    login as loginApi,
    logout as logoutApi,
} from './auth.api';

import type { LoginRequest, User } from '../../types/auth.types';

interface AuthContextValue {
    user: User | null;
    isLoading: boolean;
    isAuthenticated: boolean;
    login: (credentials: LoginRequest) => Promise<void>;
    logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(
    undefined,
);

interface AuthProviderProps {
    children: ReactNode;
}

export function AuthProvider({ children }: AuthProviderProps) {
    const [user, setUser] = useState<User | null>(null);
    const [isLoading, setIsLoading] = useState(true);

    useEffect(() => {
        const restoreSession = async () => {
            const token = sessionStorage.getItem('access_token');

            if (!token) {
                setIsLoading(false);
                return;
            }

            try {
                const response = await getCurrentUser();
                setUser(response.data);
            } catch (error) {
                if (error instanceof ApiError && error.status === 401) {
                    sessionStorage.removeItem('access_token');
                }

                setUser(null);
            } finally {
                setIsLoading(false);
            }
        };

        restoreSession();
    }, []);

    const login = async (credentials: LoginRequest) => {
        const response = await loginApi(credentials);

        sessionStorage.setItem(
            'access_token',
            response.data.access_token,
        );

        const userResponse = await getCurrentUser();

        setUser(userResponse.data);
    };

    const logout = async () => {
        try {
            await logoutApi();
        } finally {
            sessionStorage.removeItem('access_token');
            setUser(null);
        }
    };

    return (
        <AuthContext.Provider
            value={{
                user,
                isLoading,
                isAuthenticated: Boolean(user),
                login,
                logout,
            }}
        >
            {children}
        </AuthContext.Provider>
    );
}

export function useAuth() {
    const context = useContext(AuthContext);

    if (!context) {
        throw new Error(
            'useAuth must be used inside an AuthProvider',
        );
    }

    return context;
}