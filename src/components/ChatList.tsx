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
        .filter((chat) => chat.name.toLowerCase().includes(keyword.trim().toLowerCase()))
        .sort((a, b) => {
            const timeA = getChatTimestamp(a);
            const timeB = getChatTimestamp(b);
            return timeB - timeA;
        });
    return (
        <aside className="chat-list">
            <h2 className="chat-list-title">Chats</h2>

            <div className="search">
                <MagnifyingGlass color="#FF7A00" />
                <input placeholder="Tim kiem..." value={keyword} onChange={(e) => setKeyword(e.target.value)} />
            </div>

            <div className="chat-scroll">
                <div className="chat-group">
                    <span className="group-title">Pinned</span>
                    {list.filter((c) => c.pinned).map((c) => (
                        <ChatElement key={c.id} chat={c} active={c.id === activeId} onClick={() => onSelect(c.id)} />
                    ))}
                </div>
                <div className="chat-group">
                    <span className="group-title">All Chats</span>
                    {list.filter((c) => !c.pinned).map((c) => (
                        <ChatElement key={c.id} chat={c} active={c.id === activeId} onClick={() => onSelect(c.id)} />
                    ))}

                </div>
            </div>
        </aside>
    );
};
export default ChatList;