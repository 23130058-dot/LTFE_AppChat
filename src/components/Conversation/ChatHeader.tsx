import { CaretDown, MagnifyingGlass, Phone, VideoCamera } from "phosphor-react";
import type { Chat } from "../../types/chat";
import { getChatAvatar } from "../../services/avatar";

interface Props {
    chat: Chat;
    onToggleInfo?: () => void;
    infoOpen?: boolean;
}
//header cua khung chat chua cac thong tin nhu avt icon goi dien ,...

const ChatHeader = ({ chat, onToggleInfo, infoOpen }: Props) => (
    <header className="chat-header">
        <div className="chat-header-user" onClick={onToggleInfo}>
            <div className="avatar-wrap">
                <img src={getChatAvatar(chat)} alt={chat.name} className="avatar" />
                {chat.online && <span className="status-online" />}
            </div>
            <div>
                <div className="chat-name">{chat.name}</div>
                <div className="chat-status">{chat.online ? "Online" : "Offline"}</div>
            </div>
        </div>
        <div className="chat-header-actions">
            <button className="icon-btn"><VideoCamera /></button>
            <button className="icon-btn"><Phone /></button>
            <button className="icon-btn"><MagnifyingGlass /></button>
            <span className="vline" />
            <button
                className={`icon-btn ${infoOpen ? "active" : ""}`}
                onClick={onToggleInfo}
                title="Thông tin hội thoại"
                aria-label="Thông tin hội thoại"
                aria-pressed={infoOpen}
            >
                <CaretDown />
            </button>
        </div>
    </header>
);
export default ChatHeader;