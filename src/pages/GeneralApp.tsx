import { useEffect, useState } from "react";
import type { Chat } from "../types/chat";
import ChatList from "../components/ChatList";
import Conversation from "../components/Conversation";
import ConversationInfo from "../components/Conversation/ConversationInfo.tsx";
import { getUserList } from "../services/useChatApi";
import "../styles/general-app.scss";

// Trang chat chinh cua app tro chuyen chat app.

const GeneralApp = () => {
    const [chats, setChats] = useState<Chat[]>([]);
    const [activeId, setActiveId] = useState("");
    const [showInfo, setShowInfo] = useState(false); //bang thong tin hoi thoai
    const [isLoading, setIsLoading] = useState(true);
    const [loadError, setLoadError] = useState("");

    useEffect(() => {
        let cancelled = false;

        const loadChats = async () => {
            setIsLoading(true);
            setLoadError("");

            try {
                const userChats = await getUserList();

                if (cancelled) return;

                const loadedChats: Chat[] = userChats.map((item) => ({
                    id: `${item.type}-${item.name}`,
                    chatType: item.type,
                    name: item.name,
                    avatar_url:
                        item.type === 1
                            ? "https://i.pravatar.cc/100?img=15"
                            : "https://i.pravatar.cc/100?img=1",
                    last_message: "",
                    time: item.actionTime,
                    unread: 0,
                    online: false,
                    messages: [],
                }));

                setChats(loadedChats);
                setActiveId(loadedChats[0]?.id ?? "");
            } catch (error) {
                if (!cancelled) {
                    setLoadError(
                        error instanceof Error
                            ? error.message
                            : "Không tải được danh sách cuộc trò chuyện.",
                    );
                }
            } finally {
                if (!cancelled) {
                    setIsLoading(false);
                }
            }
        };

        void loadChats();

        return () => {
            cancelled = true;
        };
    }, []);

    // co the la undefined neu da xoa het cuoc tro chuyen
    const active = chats.find((c) => c.id === activeId);

    //chon chat thi xoa so tin chua doc
    const chonChat = (id: string) => {
        setActiveId(id);
        setChats(chats.map((c) => (c.id === id ? { ...c, unread: 0 } : c)));
    };

    //gui tin vao chat dang chon
    const guiTin = (text: string) => {
        const time = new Date().toLocaleTimeString("vi-VN", {
            hour: "2-digit",
            minute: "2-digit",
        });
        const tinMoi = {
            id: Date.now().toString(),
            text,
            incoming: false,
            time,
        };

        setChats(
            chats.map((c) =>
                c.id === activeId
                    ? {
                        ...c,
                        last_message: text,
                        time,
                        messages: [...c.messages, tinMoi],
                    }
                    : c,
            ),
        );
    };

    //ghim / bo ghim chat dang chon
    const ghimChat = () => {
        setChats(
            chats.map((c) =>
                c.id === activeId ? { ...c, pinned: !c.pinned } : c,
            ),
        );
    };

    //tat / bat thong bao chat dang chon
    const tatThongBao = () => {
        setChats(
            chats.map((c) =>
                c.id === activeId ? { ...c, muted: !c.muted } : c,
            ),
        );
    };

    //xoa chat dang chon, chuyen sang chat dau tien con lai
    const xoaChat = () => {
        const conLai = chats.filter((c) => c.id !== activeId);
        setChats(conLai);
        setActiveId(conLai[0]?.id ?? "");
        setShowInfo(false);
    };

    return (
        <div className="general-app">
            <ChatList
                chats={chats}
                activeId={activeId}
                onSelect={chonChat}
            />

            <div className="conversation-wrap">
                {isLoading ? (
                    <div className="conversation-empty">
                        Đang tải cuộc trò chuyện...
                    </div>
                ) : loadError ? (
                    <div className="conversation-empty">{loadError}</div>
                ) : active ? (
                    <Conversation
                        chat={active}
                        onSend={guiTin}
                        onToggleInfo={() => setShowInfo(!showInfo)}
                        infoOpen={showInfo}
                    />
                ) : (
                    <div className="conversation-empty">
                        Chưa có cuộc trò chuyện nào.
                    </div>
                )}
            </div>

            {active && showInfo && (
                <ConversationInfo
                    chat={active}
                    onClose={() => setShowInfo(false)}
                    onTogglePin={ghimChat}
                    onToggleMute={tatThongBao}
                    onDelete={xoaChat}
                />
            )}
        </div>
    );
};

export default GeneralApp;