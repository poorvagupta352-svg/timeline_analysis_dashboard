export interface LoginRequest {
    username: string;
    password: string;
}

export interface LoginResponse {
    trace_id: string;
    status_code: number;
    message: string;
    data: {
        access_token: string;
        token_type: string;
    };
}

export interface User {
    id: string;
    hid: number;
    username: string;
    email: string;
    name: string;
    customer_id: string;
    customer_name: string;
    designation_id: string;
    designation_name: string;
    department_id: string;
    department_name: string;
    status: string;
    roles: string[];
}

export interface MeResponse {
    trace_id: string;
    status_code: number;
    message: string;
    data: User;
}