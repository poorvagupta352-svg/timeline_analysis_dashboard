import { apiClient } from '../../api/client';
import type {
    LoginRequest,
    LoginResponse,
    MeResponse,
} from '../../types/auth.types';

export async function login(
    credentials: LoginRequest,
): Promise<LoginResponse> {
    return apiClient<LoginResponse>('/auth/login', {
        method: 'POST',
        body: JSON.stringify(credentials),
    });
}

export async function getCurrentUser(): Promise<MeResponse> {
    return apiClient<MeResponse>('/auth/me', {
        authenticated: true,
    });
}

export async function logout(): Promise<void> {
    await apiClient('/auth/logout', {
        method: 'POST',
        authenticated: true,
    });
}