import { apiClient } from '../../api/client';
import type {
    MachineIntervalsData,
    MachineIntervalsRequest,
} from './machine-intervals.types';

export async function getMachineIntervals(
    request: MachineIntervalsRequest,
): Promise<MachineIntervalsData> {
    const response = await apiClient<{
        data: MachineIntervalsData;
    }>('/analytics-query/machine-intervals', {
        method: 'POST',
        authenticated: true,
        body: JSON.stringify(request),
    });

    return response.data;
}