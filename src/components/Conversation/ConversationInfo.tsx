import { useState } from "react";
import type { ReactNode } from "react";
import {
    X,
    PencilSimple,
    Bell,
    BellSlash,
    PushPin,
    CaretDown,
    Image,
    FileText,
    Link,
    Warning,
    Trash,
    SignOut,
} from "phosphor-react";
import type { Chat, Message } from "../../types/chat";
import "../../styles/conservation-info.scss";

interface Props {
    chat: Chat;
    onClose: () => void;
    onTogglePin: () => void;
    onToggleMute: () => void;
    onDelete: () => void;
    onLeave?: () => void;
}

//nut tron co nhan ben duoi (Biet danh, Tat thong bao, Ghim)
interface ActionProps {
    icon: ReactNode;
    label: string;
    active?: boolean;
    onClick?: () => void;
}

const QuickAction = ({ icon, label, active, onClick }: ActionProps) => (
    <button
        className={`info-action ${active ? "active" : ""}`}
        onClick={onClick}
        type="button"
    >
        <span className="info-action-icon">{icon}</span>
        <span className="info-action-label">{label}</span>
    </button>
);

interface SectionProps {
    icon: ReactNode;
    title: string;
    emptyText: string;
    items: ReactNode[];
}

const InfoSection = ({ icon, title, emptyText, items }: SectionProps) => {
    const [open, setOpen] = useState(true);

    return (
        <section className="info-section">
            <button
                className="info-section-head"
                onClick={() => setOpen(!open)}
                aria-expanded={open}
                type="button"
            >
                <span className="info-section-icon">{icon}</span>
                <span className="info-section-title">{title}</span>
                {items.length > 0 && (
                    <span className="info-section-count">{items.length}</span>
                )}
                <CaretDown
                    className={`info-section-caret ${open ? "open" : ""}`}
                />
            </button>

            {open && (
                items.length > 0 ? (
                    <div className="info-shared-list">{items}</div>
                ) : (
                    <p className="info-section-empty">{emptyText}</p>
                )
            )}
        </section>
    );
};

function extractUrls(text: string): string[] {
    const matches = text.match(/https?:\/\/[^\s<>"']+/gi) ?? [];

    return matches
        .map((url) => url.replace(/[.,!?;:)\]}]+$/g, ""))
        .filter(Boolean);
}

function getSharedItems(messages: Message[]) {
    const images = messages.flatMap((message) => {
        if (message.subtype !== "img" || !message.img) return [];

        return [
            <a
                key={`image-${message.id}`}
                className="info-shared-item info-shared-item--image"
                href={message.img}
                target="_blank"
                rel="noreferrer"
                title={message.text || "Mở ảnh"}
            >
                <img src={message.img} alt={message.text || "Ảnh đã chia sẻ"} />
                <span>{message.text || "Ảnh đã chia sẻ"}</span>
            </a>,
        ];
    });

    const files = messages.flatMap((message) => {
        if (message.subtype !== "doc") return [];
        if (!message.fileName && !message.fileUrl) return [];

        const fileName =
            message.fileName || message.text || "Tệp đã chia sẻ";

        return [
            message.fileUrl ? (
                <a
                    key={`file-${message.id}`}
                    className="info-shared-item"
                    href={message.fileUrl}
                    target="_blank"
                    rel="noreferrer"
                    title={fileName}
                >
                    <FileText size={20} />
                    <span>{fileName}</span>
                </a>
            ) : (
                <div
                    key={`file-${message.id}`}
                    className="info-shared-item info-shared-item--disabled"
                    title={fileName}
                >
                    <FileText size={20} />
                    <span>{fileName}</span>
                </div>
            ),
        ];
    });

    const links = messages.flatMap((message) => {
        const urls = message.linkUrl
            ? [message.linkUrl]
            : extractUrls(message.text);

        return urls.map((url, index) => (
            <a
                key={`link-${message.id}-${index}`}
                className="info-shared-item"
                href={url}
                target="_blank"
                rel="noreferrer"
                title={url}
            >
                <Link size={20} />
                <span>{url}</span>
            </a>
        ));
    });

    return { images, files, links };
}

//bang thong tin hoi thoai (ben phai khung chat) - hien tai cho hoi thoai ca nhan
const ConversationInfo = ({
                              chat,
                              onClose,
                              onTogglePin,
                              onToggleMute,
                              onDelete,
                              onLeave,
                          }: Props) => {
    const { images, files, links } = getSharedItems(chat.messages);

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
                    type="button"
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
                    <QuickAction
                        icon={<PencilSimple size={20} />}
                        label="Biệt danh"
                    />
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

                {/* anh/video, file, link */}
                <InfoSection
                    icon={<Image size={20} />}
                    title="Ảnh/Video"
                    emptyText="Chưa có ảnh/video nào được chia sẻ"
                    items={images}
                />
                <InfoSection
                    icon={<FileText size={20} />}
                    title="File"
                    emptyText="Chưa có file nào được chia sẻ"
                    items={files}
                />
                <InfoSection
                    icon={<Link size={20} />}
                    title="Link"
                    emptyText="Chưa có link nào được chia sẻ"
                    items={links}
                />

                <div className="info-divider" />

                {/* bao cao + xoa */}
                <div className="info-list">
                    <button className="info-row" type="button">
                        <Warning size={20} />
                        <span>Báo cáo</span>
                    </button>
                    {chat.chatType === 1 && onLeave && (
                        <button
                            className="info-row danger"
                            onClick={handleLeave}
                            type="button"
                        >
                            <SignOut size={20} />
                            <span>Rời phòng</span>
                        </button>
                    )}
                    <button
                        className="info-row danger"
                        onClick={handleDelete}
                        type="button"
                    >
                        <Trash size={20} />
                        <span>Xóa cuộc trò chuyện</span>
                    </button>
                </div>
            </div>
        </aside>
    );
};

export default ConversationInfo;