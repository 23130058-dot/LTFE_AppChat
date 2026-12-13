import type { Chat } from "../types/chat";
import { getProfile } from "./profileStorage";

// Ảnh chữ cái đầu của tên, dùng khi người dùng chưa đặt ảnh đại diện.
export function createInitialAvatar(name: string): string {
    const initials =
        name
            .trim()
            .split(/\s+/)
            .filter(Boolean)
            .slice(-2)
            .map((part) => part[0])
            .join("")
            .toUpperCase()
            .replace(/[<>&"']/g, "") || "U";

    const svg = `
        <svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100">
            <rect width="100" height="100" rx="50" fill="#fff0e6"/>
            <text x="50" y="55" text-anchor="middle" dominant-baseline="middle"
                font-family="Arial, sans-serif" font-size="34" font-weight="700" fill="#ff7900">
                ${initials}
            </text>
        </svg>
    `;

    return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

// Ảnh đại diện lấy từ cài đặt của chính người dùng đó (nếu có), không thì dùng chữ cái đầu.
export function getUserAvatar(username: string): string {
    return getProfile(username)?.avatarUrl || createInitialAvatar(username);
}

// Chat 1-1 dùng ảnh trong cài đặt của người kia; phòng dùng ảnh mặc định chữ G
// vì API chưa có chỗ lưu ảnh của phòng.
export function getChatAvatar(chat: Chat): string {
    if (chat.chatType === 0) {
        return getUserAvatar(chat.chatTarget || chat.name);
    }

    if (chat.chatType === 1) {
        return createInitialAvatar("G");
    }

    return chat.avatar_url;
}