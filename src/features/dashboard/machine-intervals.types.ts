export interface MachineIntervalsRequest {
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
    produce_counts: boolean;
    exact_produces: boolean;
    group_produce_counts_by_part_model: boolean;
}

export interface RuntimeSegment {
    start_at: string;
    end_at: string;
    type: string;
    runtime_name: string | null;
}

export interface DowntimeSegment {
    start_at: string;
    end_at: string;
    downtime_name: string;
    type: string;
}

export interface StoppageSegment {
    start_at: string;
    end_at: string;
    stoppage_name?: string | null;
    type?: string | null;
}

export interface ProduceCount {
    bucket_start: string;
    part_model_id: string;
    ok_count: number;
    ng_count: number;
}

export interface Produce {
    produce_id: string;
    first_seen_ts: string;
    result: 'PASS' | 'FAIL';
    produce_type: string;
    part_model_id: string;
}

export interface ProduceBucket {
    bucket_start: string;
    part_model_id: string;
    produces: Produce[];
}

export interface MachineIntervalsData {
    machine_ids: number[];
    runtimes: RuntimeSegment[];
    stoppages: StoppageSegment[];
    downtimes: DowntimeSegment[];
    produce_counts: ProduceCount[];
    produces: ProduceBucket[] | null;
}