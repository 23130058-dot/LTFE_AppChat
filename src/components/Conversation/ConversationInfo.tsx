import { useState } from "react";
import type { ReactNode } from "react";
import {
    X,
    PencilSimple,
    Bell,
    BellSlash,
    PushPin,
    CaretDown,
    Link,
    Warning,
    Trash,
    SignOut,
} from "phosphor-react";
import type { Chat } from "../../types/chat";
import "../../styles/conservation-info.scss";

interface Props {
    chat: Chat;
    onClose: () => void;
    onTogglePin: () => void;
    onToggleMute: () => void;
    onDelete: () => void;
    onLeave?: () => void;
}

interface ActionProps {
    icon: ReactNode;
    label: string;
    active?: boolean;
    onClick?: () => void;
}

const QuickAction = ({ icon, label, active, onClick }: ActionProps) => (
    <button className={`info-action ${active ? "active" : ""}`} onClick={onClick}>
        <span className="info-action-icon">{icon}</span>
        <span className="info-action-label">{label}</span>
    </button>
);

interface SectionProps {
    icon: ReactNode;
    title: string;
    content: ReactNode;
}

const InfoSection = ({ icon, title, content }: SectionProps) => {
    const [open, setOpen] = useState(true);

    return (
        <section className="info-section">
            <button
                className="info-section-head"
                onClick={() => setOpen(!open)}
                aria-expanded={open}
            >
                <span className="info-section-icon">{icon}</span>
                <span className="info-section-title">{title}</span>
                <CaretDown className={`info-section-caret ${open ? "open" : ""}`} />
            </button>

            {open && content}
        </section>
    );
};

const extractLinks = (chat: Chat): string[] => {
    const linkPattern = /\b(?:https?:\/\/|www\.)[^\s<>"']+/gi;

    const links = chat.messages.flatMap((message) => {
        const matches = message.text.match(linkPattern) ?? [];

        return matches
            .map((url) => url.replace(/[.,!?;:)]+$/g, ""))
            .filter(Boolean);
    });

    return [...new Set(links)];
};

//bang thong tin hoi thoai (ben phai khung chat) - hien tai cho hoi thoai ca nhan
const ConversationInfo = ({
                              chat,
                              onClose,
                              onTogglePin,
                              onToggleMute,
                              onDelete,
                              onLeave,
                          }: Props) => {
    const sharedLinks = extractLinks(chat);

    const handleDelete = () => {
        if (
            window.confirm(
                `Xóa cuộc trò chuyện với ${chat.name}? Hành động này không thể hoàn tác.`,
            )
        ) {
            onDelete();
        }
    };

    const handleLeave = () => {
        if (window.confirm(`Rời phòng “${chat.name}”?`)) {
            onLeave?.();
        }
    };

    return (
        <aside className="info-panel">
            <header className="info-header">
                <h3>Thông tin hội thoại</h3>
                <button
                    className="icon-btn"
                    onClick={onClose}
                    title="Đóng"
                    aria-label="Đóng"
                >
                    <X />
                </button>
            </header>

            <div className="info-scroll">
                {/* avatar + ten */}
                <div className="info-profile">
                    <div className="info-avatar">
                        <img src={chat.avatar_url} alt={chat.name} />
                        {chat.online && <span className="status-online" />}
                    </div>
                    <div className="info-name">{chat.name}</div>
                    <div className="info-status">
                        {chat.online ? "Online" : "Offline"}
                    </div>
                </div>

                {/* cac nut nhanh */}
                <div className="info-actions">
                    <QuickAction icon={<PencilSimple size={20} />} label="Biệt danh" />
                    <QuickAction
                        icon={
                            chat.muted ? (
                                <BellSlash size={20} weight="fill" />
                            ) : (
                                <Bell size={20} />
                            )
                        }
                        label={chat.muted ? "Bật thông báo" : "Tắt thông báo"}
                        active={chat.muted}
                        onClick={onToggleMute}
                    />
                    <QuickAction
                        icon={
                            <PushPin
                                size={20}
                                weight={chat.pinned ? "fill" : "regular"}
                            />
                        }
                        label={chat.pinned ? "Bỏ ghim" : "Ghim trò chuyện"}
                        active={chat.pinned}
                        onClick={onTogglePin}
                    />
                </div>

                <div className="info-divider" />

                {/* link */}
                <InfoSection
                    icon={<Link size={20} />}
                    title="Link"
                    content={
                        sharedLinks.length > 0 ? (
                            sharedLinks.map((url) => (
                                <p className="info-section-empty" key={url}>
                                    <a
                                        href={url.startsWith("www.") ? `https://${url}` : url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                    >
                                        {url}
                                    </a>
                                </p>
                            ))
                        ) : (
                            <p className="info-section-empty">
                                Chưa có link nào được chia sẻ
                            </p>
                        )
                    }
                />

                <div className="info-divider" />

                {/* bao cao + xoa */}
                <div className="info-list">
                    <button className="info-row">
                        <Warning size={20} />
                        <span>Báo cáo</span>
                    </button>

                    {chat.chatType === 1 && onLeave && (
                        <button className="info-row danger" onClick={handleLeave}>
                            <SignOut size={20} />
                            <span>Rời phòng</span>
                        </button>
                    )}

                    <button className="info-row danger" onClick={handleDelete}>
                        <Trash size={20} />
                        <span>Xóa cuộc trò chuyện</span>
                    </button>
                </div>
            </div>
        </aside>
    );
};

export default ConversationInfo;