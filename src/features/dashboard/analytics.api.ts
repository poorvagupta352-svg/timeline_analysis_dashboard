import { apiClient } from '../../api/client';

import type {
    AnalyticsQueryData,
    AnalyticsQueryRequest,
} from './analytics.types';

export async function getHourlyCycleTimes(
    request: AnalyticsQueryRequest,
): Promise<AnalyticsQueryData> {
    const response = await apiClient<AnalyticsQueryData>(
        '/analytics-query',
        {
            method: 'POST',
            authenticated: true,
            body: JSON.stringify(request),
        },
    );

    return response;
}