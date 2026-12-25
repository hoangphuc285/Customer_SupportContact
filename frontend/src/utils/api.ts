const RAW_API_URL = process.env.NEXT_PUBLIC_API_URL;
export const API_BASE = (
    RAW_API_URL === undefined
        ? 'http://localhost:8080'
        : RAW_API_URL === '/'
            ? ''
            : RAW_API_URL
).replace(/\/+$/, '');

const AUTH_SKIP_PATHS = [
    '/api/auth/login',
    '/api/auth/register',
    '/api/auth/refresh',
    '/api/auth/logout',
];

let inflightRefresh: Promise<string | null> | null = null;

export function getAuthToken(): string | null {
    if (typeof window === 'undefined') return null;
    return localStorage.getItem('jwt_token') || localStorage.getItem('agent_token');
}

export function getRefreshToken(): string | null {
    if (typeof window === 'undefined') return null;
    return localStorage.getItem('refresh_token');
}

export function saveAuthTokens(accessToken?: string | null, refreshToken?: string | null): void {
    if (typeof window === 'undefined') return;
    if (accessToken) {
        localStorage.setItem('jwt_token', accessToken);
        localStorage.setItem('agent_token', accessToken);
    }
    if (refreshToken) {
        localStorage.setItem('refresh_token', refreshToken);
    }
}

export function clearAuthTokens(): void {
    if (typeof window === 'undefined') return;
    localStorage.removeItem('jwt_token');
    localStorage.removeItem('agent_token');
    localStorage.removeItem('refresh_token');
}

export function clearAuthSession(): void {
    if (typeof window === 'undefined') return;
    const rt = getRefreshToken();
    const authHeaders = getAuthHeaders(true);
    const nativeFetch: typeof fetch = (window as any).__lotusNativeFetch || window.fetch.bind(window);
    if (rt) {
        // Best-effort revoke refresh token on server
        nativeFetch(`${API_BASE}/api/auth/logout`, {
            method: 'POST',
            headers: authHeaders,
            body: JSON.stringify({ refreshToken: rt }),
        }).catch(() => {});
    }
    clearAuthTokens();
    localStorage.removeItem('user_account');
    localStorage.removeItem('user_info');
    localStorage.removeItem('user_role');
    sessionStorage.removeItem('support_chat_id');
}

export function getAuthHeaders(includeJson = false): Record<string, string> {
    const headers: Record<string, string> = {};
    if (includeJson) {
        headers['Content-Type'] = 'application/json';
    }
    const token = getAuthToken();
    if (token) {
        headers['Authorization'] = `Bearer ${token}`;
    }
    return headers;
}

export async function refreshAccessToken(fetchImpl?: typeof fetch): Promise<string | null> {
    if (typeof window === 'undefined') return null;
    const rt = getRefreshToken();
    if (!rt) return null;

    if (inflightRefresh) {
        return inflightRefresh;
    }

    const doFetch = fetchImpl || (window as any).__lotusNativeFetch || window.fetch.bind(window);

    inflightRefresh = (async () => {
        try {
            const res = await doFetch(`${API_BASE}/api/auth/refresh`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ refreshToken: rt }),
            });
            if (!res.ok) {
                if (res.status === 401 || res.status === 403) {
                    clearAuthTokens();
                }
                return null;
            }
            const data = await res.json().catch(() => null);
            const newAccess = data?.accessToken || data?.token || null;
            const newRefresh = data?.refreshToken || null;
            if (!newAccess) return null;
            saveAuthTokens(newAccess, newRefresh);
            return newAccess;
        } catch {
            return null;
        } finally {
            inflightRefresh = null;
        }
    })();

    return inflightRefresh;
}

function resolveRequestUrl(input: RequestInfo | URL): string {
    if (typeof input === 'string') return input;
    if (input instanceof URL) return input.toString();
    return input.url || '';
}

function isProtectedApiUrl(url: string): boolean {
    if (!url) return false;
    const matchesBase =
        (API_BASE && url.startsWith(API_BASE)) ||
        url.startsWith('/api/');
    if (!matchesBase) return false;
    return !AUTH_SKIP_PATHS.some((skip) => url.includes(skip));
}

export function installAuthFetchInterceptor(): void {
    if (typeof window === 'undefined') return;
    const w = window as any;
    if (w.__lotusAuthFetchInstalled) return;

    const nativeFetch: typeof fetch = window.fetch.bind(window);
    w.__lotusNativeFetch = nativeFetch;
    w.__lotusAuthFetchInstalled = true;

    window.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
        const response = await nativeFetch(input, init);
        if (response.status !== 401) {
            return response;
        }

        const url = resolveRequestUrl(input);
        if (!isProtectedApiUrl(url) || !getRefreshToken()) {
            return response;
        }

        const newToken = await refreshAccessToken(nativeFetch);
        if (!newToken) {
            return response;
        }

        const headers = new Headers(
            init?.headers ?? (input instanceof Request ? input.headers : undefined)
        );
        headers.set('Authorization', `Bearer ${newToken}`);

        if (input instanceof Request) {
            return nativeFetch(new Request(input, { ...init, headers }));
        }
        return nativeFetch(input, { ...init, headers });
    };
}
