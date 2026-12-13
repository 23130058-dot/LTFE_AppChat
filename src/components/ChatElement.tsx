import type { Chat } from "../types/chat";
import { getChatAvatar } from "../services/avatar";

interface Props {
    chat: Chat;
    active: boolean;
    onClick: () => void;
}

// Chuẩn hóa thời gian trong danh sách về dạng HH:mm.
function formatChatTime(value: string): string {
    if (!value) return "";

    // Nếu dữ liệu đã có dạng HH:mm hoặc HH:mm:ss thì chỉ lấy giờ và phút.
    const timeOnly = value.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
    if (timeOnly) {
        return `${timeOnly[1].padStart(2, "0")}:${timeOnly[2]}`;
    }

    // Hỗ trợ chuỗi ngày giờ như 2026-12-06 03:09:16 hoặc ISO.
    const normalizedValue = value.includes("T") ? value : value.replace(" ", "T");
    const date = new Date(normalizedValue);
    if (Number.isNaN(date.getTime())) return value;

    return date.toLocaleTimeString("vi-VN", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
    });
}

// Mỗi dòng đại diện cho một cuộc trò chuyện cá nhân hoặc nhóm.
const ChatElement = ({ chat, active, onClick }: Props) => (
    <div className={`chat-item ${active ? "active" : ""}`} onClick={onClick}>
        <div className="avatar-wrap">
            <img src={getChatAvatar(chat)} alt={chat.name} className="avatar" />
            {chat.online && <span className="status-online" />}
        </div>
        <div className="chat-info">
            <div className="chat-name">{chat.name}</div>
            <div className="chat-last">{chat.last_message}</div>
        </div>
        <div className="chat-meta">
            <span className="chat-time">{formatChatTime(chat.time)}</span>
            {chat.unread > 0 && <span className="badge-unread">{chat.unread}</span>}
        </div>
    </div>
);

export default ChatElement;