export interface AnalyticsQueryRequest {
    entity_scope: {
        type: 'asset';
        asset: {
            asset_id: string;
            asset_level_id: number;
        };
    };

    time_range: {
        from_ts: string;
        to_ts: string;
    };

    metrics: [
        'ideal_cycle_time_seconds',
        'actual_cycle_time_seconds',
    ];

    distribution: 'hourly';
}

export interface AnalyticsQueryRow {
    entity_type: string;
    entity_id: string;
    parent_entity: string | null;
    asset_level_id: number;
    bucket_start: string;

    ideal_cycle_time_seconds: number | null;
    actual_cycle_time_seconds: number | null;
}

export interface AnalyticsQueryData {
    trace_id: string;
    status_code: number;
    message: string;
    data: AnalyticsQueryRow[];
}