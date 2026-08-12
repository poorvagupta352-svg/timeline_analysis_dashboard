import { apiClient } from '../../api/client';
import type {
    AssetsTreeResponse,
    ShiftsResponse,
} from './dashboard.types';

export function getAssetsTree(): Promise<AssetsTreeResponse> {
    return apiClient<AssetsTreeResponse>('/core/assets/tree', {
        authenticated: true,
    });
}

export function getShifts(): Promise<ShiftsResponse> {
    return apiClient<ShiftsResponse>('/core/shifts', {
        authenticated: true,
    });
}