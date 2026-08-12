const API_BASE_URL = import.meta.env.VITE_API_BASE_URL;

type RequestOptions = RequestInit & {
    authenticated?: boolean;
};

export class ApiError extends Error {
    status: number;

    constructor(message: string, status: number) {
        super(message);
        this.name = 'ApiError';
        this.status = status;
    }
}

const MAX_RETRIES = 2;

const sleep = (ms: number) =>
    new Promise((resolve) => setTimeout(resolve, ms));

export async function apiClient<T>(
    endpoint: string,
    options: RequestOptions = {},
): Promise<T> {
    const {
        authenticated = false,
        headers,
        ...requestOptions
    } = options;

    let attempt = 0;

    while (true) {
        const token = sessionStorage.getItem('access_token');

        try {
            const response = await fetch(
                `${API_BASE_URL}${endpoint}`,
                {
                    ...requestOptions,
                    headers: {
                        'Content-Type': 'application/json',
                        ...(authenticated && token
                            ? {
                                Authorization: `Bearer ${token}`,
                            }
                            : {}),
                        ...headers,
                    },
                },
            );

            const body = await response
                .json()
                .catch(() => null);

            if (response.ok) {
                return body as T;
            }

            // Session expired
            if (
                response.status === 401 &&
                authenticated
            ) {
                sessionStorage.removeItem(
                    'access_token',
                );

                window.location.href = '/login';

                throw new ApiError(
                    'Session expired. Please login again.',
                    401,
                );
            }

            // Access denied
            if (response.status === 403) {
                throw new ApiError(
                    body?.message || 'Access denied',
                    403,
                );
            }

            // Validation error
            if (response.status === 422) {
                throw new ApiError(
                    body?.message ||
                    'Validation error',
                    422,
                );
            }

            // Retry server errors
            if (
                response.status >= 500 &&
                attempt < MAX_RETRIES
            ) {
                attempt += 1;

                // 500ms, then 1000ms
                await sleep(500 * attempt);

                continue;
            }

            throw new ApiError(
                body?.message ||
                'Something went wrong',
                response.status,
            );
        } catch (error) {
            // Don't retry client-side errors
            if (error instanceof ApiError) {
                throw error;
            }

            // Network failure
            if (attempt < MAX_RETRIES) {
                attempt += 1;

                await sleep(500 * attempt);

                continue;
            }

            throw new ApiError(
                'Unable to connect to the server.',
                0,
            );
        }
    }
}