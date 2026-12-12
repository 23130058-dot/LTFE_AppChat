export type ProfileGender = 'male' | 'female' | 'other';

export interface StoredProfile {
    name: string;
    username: string;
    phone: string;
    email: string;
    gender: ProfileGender;
    birthDate: string;
    bio: string;
    avatarUrl?: string;
}

const LEGACY_LOGIN_CODE_KEY = "appchat_re_login_code";
const LOGIN_CODE_PREFIX = "appchat_re_login_code:";
const PROFILE_PREFIX = 'appchat_profile_';
const LEGACY_CURRENT_USER_KEY = 'appchat_current_user';
const SESSION_USER_KEY = 'appchat_session_user';

export const PROFILE_UPDATED_EVENT = "appchat:profile-updated";

function normalizeUsername(username: string): string {
    return username.trim().toLowerCase();
}

function profileKey(username: string): string {
    return `${PROFILE_PREFIX}${normalizeUsername(username)}`;
}

function loginCodeKey(username: string): string {
    return `${LOGIN_CODE_PREFIX}${normalizeUsername(username)}`;
}

function migrateLegacySession(): void {
    if (typeof window === "undefined") return;
    if (sessionStorage.getItem(SESSION_USER_KEY)) return;

    const legacyUser = localStorage.getItem(LEGACY_CURRENT_USER_KEY);
    const legacyCode = localStorage.getItem(LEGACY_LOGIN_CODE_KEY);

    if (!legacyUser) {
        localStorage.removeItem(LEGACY_LOGIN_CODE_KEY);
        return;
    }

    const username = normalizeUsername(legacyUser);

    sessionStorage.setItem(SESSION_USER_KEY, username);

    if (legacyCode) {
        sessionStorage.setItem(loginCodeKey(username), legacyCode);
    }

    localStorage.removeItem(LEGACY_CURRENT_USER_KEY);
    localStorage.removeItem(LEGACY_LOGIN_CODE_KEY);
}

export function saveRegisteredProfile(profile: StoredProfile): void {
    localStorage.setItem(profileKey(profile.username), JSON.stringify(profile));
}

export function getProfile(username: string): StoredProfile | null {
    const raw = localStorage.getItem(profileKey(username));
    if (!raw) return null;

    try {
        return JSON.parse(raw) as StoredProfile;
    } catch {
        localStorage.removeItem(profileKey(username));
        return null;
    }
}

export function setCurrentUser(username: string): void {
    migrateLegacySession();

    const normalizedUsername = normalizeUsername(username);
    const previousUsername = sessionStorage.getItem(SESSION_USER_KEY);

    if (
        previousUsername &&
        previousUsername !== normalizedUsername
    ) {
        sessionStorage.removeItem(loginCodeKey(previousUsername));
    }

    sessionStorage.setItem(SESSION_USER_KEY, normalizedUsername);
}

export function getCurrentUser(): string {
    migrateLegacySession();
    return sessionStorage.getItem(SESSION_USER_KEY) || '';
}

export function getCurrentProfile(): StoredProfile | null {
    const username = getCurrentUser();
    return username ? getProfile(username) : null;
}

export function saveCurrentProfile(profile: StoredProfile): void {
    saveRegisteredProfile(profile);
    setCurrentUser(profile.username);

    if (typeof window !== "undefined") {
        window.dispatchEvent(new Event(PROFILE_UPDATED_EVENT));
    }
}

export function clearCurrentUser(): void {
    migrateLegacySession();

    const username = sessionStorage.getItem(SESSION_USER_KEY);

    if (username) {
        sessionStorage.removeItem(loginCodeKey(username));
    }

    sessionStorage.removeItem(SESSION_USER_KEY);
}

export function setLoginCode(code: string, username?: string): void {
    migrateLegacySession();

    const account = normalizeUsername(username || getCurrentUser());
    if (!account) return;

    sessionStorage.setItem(loginCodeKey(account), code);
}

export function getLoginCode(username?: string): string {
    migrateLegacySession();

    const account = normalizeUsername(username || getCurrentUser());
    if (!account) return '';

    return sessionStorage.getItem(loginCodeKey(account)) || '';
}

export function clearLoginCode(username?: string): void {
    migrateLegacySession();

    const account = normalizeUsername(username || getCurrentUser());

    if (account) {
        sessionStorage.removeItem(loginCodeKey(account));
    }
}