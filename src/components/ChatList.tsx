import { useState } from "react";
import { MagnifyingGlass } from "phosphor-react";
import type { Chat } from "../types/chat";
import ChatElement from "./ChatElement";

interface Props {
    chats: Chat[];
    activeId: string;
    onSelect: (id: string) => void;
}

//danh sach hien thi cac chatElement, moi chat element co the la friend hay la group nam trong list.

function getChatTimestamp(chat: Chat): number {
    if (chat.lastActivityAt) return chat.lastActivityAt;

    const time = chat.time.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
    if (!time) return 0;

    const date = new Date();
    date.setHours(Number(time[1]), Number(time[2]), Number(time[3] || 0), 0);
    return date.getTime();
}

const ChatList = ({ chats, activeId, onSelect }: Props) => {
    const [keyword, setKeyword] = useState("");

    // Lọc theo tên, sau đó đưa cuộc trò chuyện có hoạt động mới nhất lên trước.
    const list = chats
        .filter((chat) =>
            chat.name.toLowerCase().includes(keyword.trim().toLowerCase()),
        )
        .sort((a, b) => {
            const timeA = getChatTimestamp(a);
            const timeB = getChatTimestamp(b);
            return timeB - timeA;
        });

    const personalChats = list.filter((chat) => chat.chatType === 0);
    const groupChats = list.filter((chat) => chat.chatType === 1);

    const pinnedPersonalChats = personalChats.filter((chat) => chat.pinned);
    const pinnedGroupChats = groupChats.filter((chat) => chat.pinned);
    const regularPersonalChats = personalChats.filter((chat) => !chat.pinned);
    const regularGroupChats = groupChats.filter((chat) => !chat.pinned);

    const renderChats = (items: Chat[]) =>
        items.map((chat) => (
            <ChatElement
                key={chat.id}
                chat={chat}
                active={chat.id === activeId}
                onClick={() => onSelect(chat.id)}
            />
        ));

    return (
        <aside className="chat-list">
            <h2 className="chat-list-title">Chats</h2>

            <div className="search">
                <MagnifyingGlass color="#FF7A00" />
                <input
                    placeholder="Tìm kiếm đoạn chat..."
                    value={keyword}
                    onChange={(event) => setKeyword(event.target.value)}
                />
            </div>

            <div className="chat-scroll">
                {pinnedPersonalChats.length > 0 && (
                    <div className="chat-group">
                        <span className="group-title">
                            Đã ghim · Trò chuyện cá nhân
                        </span>
                        {renderChats(pinnedPersonalChats)}
                    </div>
                )}

                {pinnedGroupChats.length > 0 && (
                    <div className="chat-group">
                        <span className="group-title">Đã ghim · Nhóm</span>
                        {renderChats(pinnedGroupChats)}
                    </div>
                )}

                {regularPersonalChats.length > 0 && (
                    <div className="chat-group">
                        <span className="group-title">
                            Trò chuyện cá nhân
                        </span>
                        {renderChats(regularPersonalChats)}
                    </div>
                )}

                {regularGroupChats.length > 0 && (
                    <div className="chat-group">
                        <span className="group-title">Nhóm</span>
                        {renderChats(regularGroupChats)}
                    </div>
                )}

                {list.length === 0 && (
                    <p className="chat-list__empty">
                        Không tìm thấy cuộc trò chuyện.
                    </p>
                )}
            </div>
        </aside>
    );
};

export default ChatList;