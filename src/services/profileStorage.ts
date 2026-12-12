export type ProfileGender = 'male' | 'female' | 'other';

export interface StoredProfile {
    name: string;
    username: string;
    phone: string;
    email: string;
    gender: ProfileGender;
    birthDate: string;
    bio: string;
}

const LOGIN_CODE_KEY = "appchat_re_login_code";
const PROFILE_PREFIX = 'appchat_profile_';
const CURRENT_USER_KEY = 'appchat_current_user';

function normalizeUsername(username: string): string {
    return username.trim().toLowerCase();
}

function profileKey(username: string): string {
    return `${PROFILE_PREFIX}${normalizeUsername(username)}`;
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
    sessionStorage.setItem(CURRENT_USER_KEY, normalizeUsername(username));
}

export function getCurrentUser(): string {
    return sessionStorage.getItem(CURRENT_USER_KEY) || '';
}

export function getCurrentProfile(): StoredProfile | null {
    const username = getCurrentUser();
    return username ? getProfile(username) : null;
}

export function saveCurrentProfile(profile: StoredProfile): void {
    saveRegisteredProfile(profile);
    setCurrentUser(profile.username);
}

export function clearCurrentUser(): void {
    sessionStorage.removeItem(CURRENT_USER_KEY);
}

export function setLoginCode(code: string): void {
    sessionStorage.setItem(LOGIN_CODE_KEY, code);
}

export function getLoginCode(): string {
    return sessionStorage.getItem(LOGIN_CODE_KEY) || "";
}

export function clearLoginCode(): void {
    sessionStorage.removeItem(LOGIN_CODE_KEY);
}