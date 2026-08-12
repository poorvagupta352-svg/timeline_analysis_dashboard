export interface AssetNode {
    id: string;
    hid: number;
    codename: string | null;
    name: string;
    assetlevel_id: number;
    hierarchy: string | null;
    customer_id: string | null;
    children: AssetNode[];
}

export interface AssetsTreeResponse {
    trace_id: string;
    status_code: number;
    message: string;
    data: AssetNode[];
}

export interface ShiftOption {
    shift: Shift;
    startTime: string;
    endTime: string;
}

export interface Shift {
    id: string;
    code: string;
    name: string;
    shift_timings: string[];
    customer_id: string | null;
    plant_id: string | null;
    is_active: boolean;
}

export interface ShiftsResponse {
    trace_id: string;
    status_code: number;
    message: string;
    data: Shift[];
}