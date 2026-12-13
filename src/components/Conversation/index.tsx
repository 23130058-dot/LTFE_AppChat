import { useEffect, useRef, useState } from "react";
import type { Chat } from "../../types/chat";
import { matchText } from "../../services/textMatcherSearch.ts";
import ChatHeader from "./ChatHeader";
import ChatFooter from "./ChatFooter";
import { Timeline, TextMsg, MediaMsg, DocMsg, LinkMsg, ReplyMsg } from "./MsgTypes";

interface Props {
    chat: Chat;
    onSend: (text: string) => void;
    onToggleInfo?: () => void;
    infoOpen?: boolean;
}
//khung chat o giua

const Conversation = ({ chat, onSend, onToggleInfo, infoOpen }: Props) => {
    const endRef = useRef<HTMLDivElement>(null);

    //Tìm kiếm tin nhắn:
    const [searchOpen, setSearchOpen] = useState(false);
    const [keyword, setKeyword] = useState("");
    const searching = searchOpen && keyword.trim() !== "";

    const shownMessages = searching
        ? chat.messages.filter(
            (m) =>
                m.subtype !== "divider" &&
                matchText([m.text, m.reply, m.fileName].filter(Boolean).join(" "), keyword),
        )
        : chat.messages;

    //Nếu có tin nhắn mới thì cuộn xuống dưới, không cuộn khi đang tìm kiếm
    useEffect(() => {
        if (searching) return;
        endRef.current?.scrollIntoView({ behavior: "smooth" });
    }, [chat.id, chat.messages.length, searching]);

    //doi chat thi dong thanh tim kiem
    useEffect(() => {
        setSearchOpen(false);
        setKeyword("");
    }, [chat.id]);

    const toggleSearch = () => {
        setSearchOpen((open) => !open);
        setKeyword("");
    };

    return (
        <div className="conversation">
            <ChatHeader
                chat={chat}
                onToggleInfo={onToggleInfo}
                infoOpen={infoOpen}
                onToggleSearch={toggleSearch}
                searchOpen={searchOpen}/>

            {searchOpen && (
                <div className="search-bar">
                    <input
                        autoFocus
                        className="search-input"
                        placeholder="Tìm tin nhắn trong hội thoại..."
                        value={keyword}
                        onChange={(e) => setKeyword(e.target.value)}
                        onKeyDown={(e) => e.key === "Escape" && toggleSearch()}
                    />
                </div>
            )}

            <div className="conversation-body">
                <div className="messages">
                    {searching && shownMessages.length === 0 && (
                        <div className="search-empty">Không tìm thấy tin nhắn nào</div>
                    )}
                    {shownMessages.map((m) => {
                        // Trong phòng chat hiện tên và avatar của người gửi.
                        const group = chat.chatType === 1;
                        if (m.subtype === "divider") return <Timeline key={m.id} el={m} />;
                        if (m.subtype === "img") return <MediaMsg key={m.id} el={m} group={group} />;
                        if (m.subtype === "doc") return <DocMsg key={m.id} el={m} group={group} />;
                        if (m.subtype === "link") return <LinkMsg key={m.id} el={m} group={group} />;
                        if (m.subtype === "reply") return <ReplyMsg key={m.id} el={m} group={group} />;
                        return <TextMsg key={m.id} el={m} group={group} />;
                    })}
                </div>
                <div ref={endRef} />
            </div>
            <ChatFooter onSend={onSend} />
        </div>

    );
};
export default Conversation;
