import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import type { Chat, Message } from "../types/chat";
import type { Friend } from "../types/friend";
import ChatList from "../components/ChatList";
import Conversation from "../components/Conversation";
import ConversationInfo from "../components/Conversation/ConversationInfo.tsx";
import {checkUserOnline, getChatHistory, getUserList, leaveRoom, sendChat,} from "../services/useChatApi";
import {ensureSocketAuthenticated, onMessage,} from "../services/appChatSocket";
import { getCurrentUser, getLoginCode } from "../services/profileStorage";
import "../styles/general-app.scss";

type AppLocationState = { selectedFriend?: Friend };
type ChatWithMembers = Chat & { members?: string[] };
type SavedChatState = { chats: ChatWithMembers[]; activeId: string };

type SendChatSocketResponse = {
    status?: string;
    event?: string;
    data?: {
        name?: string;
        to?: string;
        mes?: string;
        type?: number;
    };
};

function getActivityTimestamp(value?: string): number {
    if (!value) return 0;

    // Hỗ trợ cả chuỗi ISO và định dạng ngày giờ thường do API trả về.
    const timestamp = Date.parse(value);
    if (Number.isFinite(timestamp)) return timestamp;

    const timeOnly = value.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
    if (timeOnly) {
        const now = new Date();
        now.setHours(
            Number(timeOnly[1]),
            Number(timeOnly[2]),
            Number(timeOnly[3] || 0),
            0,
        );
        return now.getTime();
    }

    return 0;
}

function getGroupMembers(
    owner: string | undefined,
    users: Array<{ name: string }> | undefined,
    currentUser: string,
): string[] {
    const names = [
        ...(owner ? [owner] : []),
        ...(users ?? []).map((member) => member.name),
        currentUser,
    ];
    const uniqueMembers = new Map<string, string>();

    names.forEach((name) => {
        const cleanName = name?.trim();
        if (cleanName) {
            uniqueMembers.set(cleanName.toLowerCase(), cleanName);
        }
    });

    return [...uniqueMembers.values()];
}

function getChatStorageKey(): string {
    const user = getCurrentUser() || "guest";
    return `appchat:conversations:${user.trim().toLowerCase()}`;
}

// Danh sách chat đã xóa (lưu theo tài khoản) để lần đăng nhập sau không tự thêm lại từ server.
function getChatKey(chatType: 0 | 1, name: string): string {
    return `${chatType}-${name.trim().toLowerCase()}`;
}

function readDeletedChats(): Set<string> {
    try {
        const raw = localStorage.getItem(`${getChatStorageKey()}:deleted`);
        const list: unknown = raw ? JSON.parse(raw) : [];

        return new Set(
            Array.isArray(list)
                ? list.filter((item): item is string => typeof item === "string")
                : [],
        );
    } catch {
        return new Set();
    }
}

function writeDeletedChats(deleted: Set<string>): void {
    try {
        localStorage.setItem(
            `${getChatStorageKey()}:deleted`,
            JSON.stringify([...deleted]),
        );
    } catch (error) {
        console.error("Không thể lưu danh sách chat đã xóa:", error);
    }
}

function markChatDeleted(chatType: 0 | 1, name: string): void {
    const deleted = readDeletedChats();
    deleted.add(getChatKey(chatType, name));
    writeDeletedChats(deleted);
}

function unmarkChatDeleted(chatType: 0 | 1, name: string): void {
    const deleted = readDeletedChats();

    if (deleted.delete(getChatKey(chatType, name))) {
        writeDeletedChats(deleted);
    }
}

function readSavedChats(): SavedChatState {
    try {
        const raw = localStorage.getItem(getChatStorageKey());
        if (!raw) return { chats: [], activeId: "" };

        const parsed = JSON.parse(raw) as Partial<SavedChatState>;
        const chats = Array.isArray(parsed.chats) ? parsed.chats : [];

        return {
            chats: chats.filter((chat): chat is ChatWithMembers =>
                Boolean(
                    chat &&
                    typeof chat.id === "string" &&
                    typeof chat.name === "string" &&
                    Array.isArray(chat.messages),
                ),
            ),
            activeId:
                typeof parsed.activeId === "string" ? parsed.activeId : "",
        };
    } catch (error) {
        console.warn("Không đọc được dữ liệu chat đã lưu:", error);
        return { chats: [], activeId: "" };
    }
}

const GeneralApp = () => {
    const [initialSaved] = useState<SavedChatState>(() => readSavedChats());
    const [chats, setChats] = useState<ChatWithMembers[]>(initialSaved.chats);
    const [activeId, setActiveId] = useState(initialSaved.activeId);
    const [showInfo, setShowInfo] = useState(false);
    const [isLoading, setIsLoading] = useState(
        initialSaved.chats.length === 0,
    );
    const [loadError, setLoadError] = useState("");
    const [hasLoaded, setHasLoaded] = useState(
        initialSaved.chats.length > 0,
    );
    const [historyLoading, setHistoryLoading] = useState(false);
    const [historyError, setHistoryError] = useState("");
    const [presenceVersion, setPresenceVersion] = useState(0);
    const chatsRef = useRef<ChatWithMembers[]>(initialSaved.chats);
    const location = useLocation();
    const navigate = useNavigate();

    useEffect(() => {
        chatsRef.current = chats;
    }, [chats]);

    useEffect(() => {
        if (!hasLoaded) return;

        try {
            localStorage.setItem(
                getChatStorageKey(),
                JSON.stringify({ chats, activeId }),
            );
        } catch (error) {
            console.error("Không thể lưu cuộc trò chuyện:", error);
        }
    }, [chats, activeId, hasLoaded]);

    useEffect(() => {
        let cancelled = false;

        const loadChats = async () => {
            // Nếu đã có dữ liệu local thì vẫn hiển thị ngay, không che khung chat.
            if (initialSaved.chats.length === 0) setIsLoading(true);
            setLoadError("");

            try {
                const user = getCurrentUser();
                const code = getLoginCode();

                if (!user || !code) {
                    throw new Error(
                        "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.",
                    );
                }

                await ensureSocketAuthenticated(user, code);
                if (cancelled) return;

                const userChats = await getUserList(10000);
                if (cancelled) return;

                const serverChats: ChatWithMembers[] = userChats.map((item) => {
                    const id = `${item.type}-${item.name}`;
                    const previous = initialSaved.chats.find(
                        (chat) =>
                            chat.id === id ||
                            (chat.chatType === item.type &&
                                chat.name.toLowerCase() ===
                                item.name.toLowerCase()),
                    );

                    return {
                        id,
                        chatType: item.type,
                        chatTarget: item.name,
                        name: item.name,
                        avatar_url:
                            previous?.avatar_url ||
                            (item.type === 1
                                ? "https://i.pravatar.cc/100?img=15"
                                : "https://i.pravatar.cc/100?img=1"),
                        last_message: previous?.last_message || "",
                        time: item.actionTime || previous?.time || "",
                        lastActivityAt:
                            getActivityTimestamp(item.actionTime) ||
                            previous?.lastActivityAt ||
                            0,
                        unread: previous?.unread || 0,
                        online: previous?.online || false,
                        pinned: previous?.pinned,
                        muted: previous?.muted,
                        members: previous?.members,
                        owner: previous?.owner,
                        memberOnline: previous?.memberOnline,
                        messages: previous?.messages || [],
                    };
                });

                // GET_USER_LIST của server trả cả người dùng/phòng của người khác,
                // nên chỉ giữ chat đã có trên máy này và cập nhật thông tin từ server.
                const serverChatsById = new Map<string, ChatWithMembers>(
                    serverChats.map(
                        (chat): [string, ChatWithMembers] => [chat.id, chat],
                    ),
                );

                // Giữ phòng đã lưu (chỉ phòng đã xác minh là thành viên mới được lưu) và chat 1-1 đã có tin nhắn.
                // Danh sách server chỉ có chat gần đây nên không được dùng để xóa phòng đã lưu.
                const mergedChats: ChatWithMembers[] = initialSaved.chats
                    .filter(
                        (chat) =>
                            chat.chatType === 1 ||
                            (chat.chatType === 0 && chat.messages.length > 0),
                    )
                    .map((chat) => serverChatsById.get(chat.id) ?? chat);

                const selectedFriend = (
                    location.state as AppLocationState | null
                )?.selectedFriend;

                let nextActiveId = mergedChats.some(
                    (chat) => chat.id === initialSaved.activeId,
                )
                    ? initialSaved.activeId
                    : (mergedChats[0]?.id ?? "");

                if (selectedFriend) {
                    unmarkChatDeleted(0, selectedFriend.username);

                    const friendName = selectedFriend.name
                        .trim()
                        .toLowerCase();
                    const friendUsername = selectedFriend.username
                        .trim()
                        .toLowerCase();

                    let selectedChat = mergedChats.find(
                        (chat) =>
                            chat.chatType === 0 &&
                            (chat.name.trim().toLowerCase() === friendName ||
                                chat.name.trim().toLowerCase() ===
                                friendUsername ||
                                chat.id === `0-${selectedFriend.chatId}`),
                    );

                    if (!selectedChat) {
                        selectedChat = {
                            id: `0-${selectedFriend.chatId || selectedFriend.username}`,
                            chatType: 0,
                            chatTarget: selectedFriend.username,
                            name: selectedFriend.name,
                            avatar_url: selectedFriend.avatar_url,
                            last_message: "",
                            time: "",
                            unread: 0,
                            online: selectedFriend.online,
                            messages: [],
                        };

                        mergedChats.unshift(selectedChat);
                    }

                    nextActiveId = selectedChat.id;
                    navigate(location.pathname, {
                        replace: true,
                        state: null,
                    });
                }

                setChats(mergedChats);
                setActiveId(nextActiveId);
                setHasLoaded(true);

                // Xác minh chat cá nhân mới và tải thành viên của từng nhóm từ server.
                const currentUserName = user.trim().toLowerCase();
                const deletedChats = readDeletedChats();

                void (async () => {
                    for (const serverChat of serverChats) {
                        if (cancelled) return;

                        // Chat mình đã xóa thì không tự thêm lại từ danh sách server.
                        if (
                            deletedChats.has(
                                getChatKey(
                                    serverChat.chatType ?? 0,
                                    serverChat.chatTarget || serverChat.name,
                                ),
                            )
                        ) {
                            continue;
                        }

                        const existingChat = mergedChats.find(
                            (chat) => chat.id === serverChat.id,
                        );

                        // Chat cá nhân đã có thì không cần tải lại lịch sử ở bước xác minh.
                        // Group vẫn tải lịch sử để lấy danh sách thành viên mới nhất.
                        if (
                            existingChat &&
                            serverChat.chatType !== 1
                        ) {
                            continue;
                        }

                        try {
                            const history = await getChatHistory(
                                serverChat.chatTarget || serverChat.name,
                                1,
                                5000,
                                serverChat.chatType,
                            );
                            if (cancelled) return;

                            if (
                                serverChat.chatType === 0 &&
                                history.chatMess.length === 0
                            ) {
                                continue;
                            }

                            // Server cho đọc lịch sử cả phòng mình không tham gia,
                            // nên phải là chủ phòng hoặc có trong danh sách thành viên.
                            if (serverChat.chatType === 1) {
                                const isMember =
                                    String(history.own ?? "")
                                        .trim()
                                        .toLowerCase() === currentUserName ||
                                    (history.user ?? []).some(
                                        (member) =>
                                            member.name.trim().toLowerCase() ===
                                            currentUserName,
                                    );

                                if (!isMember) continue;
                            }

                            const members =
                                serverChat.chatType === 1
                                    ? getGroupMembers(
                                        history.own,
                                        history.user,
                                        user,
                                    )
                                    : undefined;

                            const verifiedMessages: Message[] =
                                history.chatMess.map((item) => {
                                    const createAt = item.createAt ?? "";
                                    const date = new Date(
                                        createAt.replace(" ", "T"),
                                    );

                                    return {
                                        id: String(item.id),
                                        text: item.mes,
                                        sender: item.name,
                                        incoming:
                                            item.name.trim().toLowerCase() !==
                                            currentUserName,
                                        time: Number.isNaN(date.getTime())
                                            ? createAt
                                            : date.toLocaleTimeString("vi-VN", {
                                                hour: "2-digit",
                                                minute: "2-digit",
                                            }),
                                    };
                                });

                            const latest =
                                verifiedMessages[verifiedMessages.length - 1];

                            setChats((current) => {
                                const existing = current.some(
                                    (chat) => chat.id === serverChat.id,
                                );

                                if (existing) {
                                    return current.map((chat) =>
                                        chat.id === serverChat.id
                                            ? {
                                                ...chat,
                                                members:
                                                    members ?? chat.members,
                                                owner:
                                                    history.own?.trim() ||
                                                    chat.owner,
                                            }
                                            : chat,
                                    );
                                }

                                return [
                                    ...current,
                                    {
                                        ...serverChat,
                                        members,
                                        owner: history.own?.trim() || undefined,
                                        messages: verifiedMessages,
                                        last_message:
                                            latest?.text ??
                                            serverChat.last_message,
                                    },
                                ];
                            });
                        } catch {
                            // Không phải chat của mình (ví dụ chưa tham gia phòng): bỏ qua.
                        }
                    }

                    if (!cancelled) {
                        setPresenceVersion((version) => version + 1);
                    }
                })();
            } catch (error) {
                if (!cancelled) {
                    const message =
                        error instanceof Error
                            ? error.message
                            : "Không tải được danh sách cuộc trò chuyện.";

                    if (initialSaved.chats.length === 0) {
                        setLoadError(message);
                    } else {
                        console.warn(message);
                    }

                    setHasLoaded(true);
                }
            } finally {
                if (!cancelled) setIsLoading(false);
            }
        };

        void loadChats();

        return () => {
            cancelled = true;
        };
    }, []);

    // Kiểm tra trạng thái cá nhân và trạng thái thành viên trong nhóm.
    // Cập nhật trạng thái online của một user vào chat 1-1 và các phòng có user đó.
    const applyPresence = (name: string, online: boolean) => {
        const key = name.trim().toLowerCase();
        if (!key) return;

        setChats((current) =>
            current.map((chat) => {
                if (chat.chatType === 0) {
                    const target = (chat.chatTarget || chat.name)
                        .trim()
                        .toLowerCase();

                    return target === key
                        ? { ...chat, online, onlineCheckedAt: Date.now() }
                        : chat;
                }

                if (chat.chatType === 1 && chat.members) {
                    const memberKeys = chat.members.map((member) =>
                        member.trim().toLowerCase(),
                    );
                    if (!memberKeys.includes(key)) return chat;

                    const memberOnline = { ...chat.memberOnline, [key]: online };
                    const states = memberKeys.map((member) => memberOnline[member]);

                    // Có ít nhất một thành viên online thì nhóm online.
                    // Chưa kiểm tra hết mà chưa thấy ai online thì giữ trạng thái cũ.
                    const groupOnline = states.some((state) => state === true)
                        ? true
                        : states.every((state) => state !== undefined)
                            ? false
                            : chat.online;

                    return {
                        ...chat,
                        memberOnline,
                        online: groupOnline,
                        onlineCheckedAt: Date.now(),
                    };
                }

                return chat;
            }),
        );
    };

    // Kiểm tra nền cho các chat gần đây: cập nhật từng người ngay khi có kết quả.
    useEffect(() => {
        if (!hasLoaded) return;

        let cancelled = false;
        let refreshing = false;

        const refreshPresence = async () => {
            if (refreshing) return;
            refreshing = true;

            try {
                const currentUser = getCurrentUser().trim().toLowerCase();

                // Mình đang dùng app nên chắc chắn đang online.
                if (currentUser) applyPresence(currentUser, true);

                const targets = new Map<string, string>();

                [...chatsRef.current]
                    .sort(
                        (a, b) => (b.lastActivityAt ?? 0) - (a.lastActivityAt ?? 0),
                    )
                    .forEach((chat) => {
                        const names =
                            chat.chatType === 1
                                ? (chat.members ?? [])
                                : [chat.chatTarget || chat.name];

                        names.forEach((name) => {
                            const cleanName = name.trim();
                            const key = cleanName.toLowerCase();

                            if (cleanName && key !== currentUser && !targets.has(key)) {
                                targets.set(key, cleanName);
                            }
                        });
                    });

                // Chỉ kiểm tra tối đa 30 người gần đây nhất để hàng đợi không bị tắc.
                for (const name of [...targets.values()].slice(0, 30)) {
                    if (cancelled) return;

                    try {
                        applyPresence(name, await checkUserOnline(name, 5000));
                    } catch (error) {
                        console.warn(
                            `Không kiểm tra được trạng thái của ${name}:`,
                            error,
                        );
                    }
                }
            } finally {
                refreshing = false;
            }
        };

        void refreshPresence();

        const intervalId = window.setInterval(() => {
            void refreshPresence();
        }, 20000);

        // Quay lại tab thì cập nhật ngay, không chờ đến chu kỳ kế tiếp.
        const handleFocus = () => {
            void refreshPresence();
        };
        window.addEventListener("focus", handleFocus);

        return () => {
            cancelled = true;
            window.clearInterval(intervalId);
            window.removeEventListener("focus", handleFocus);
        };
    }, [hasLoaded, presenceVersion]);

    // Trạng thái online quá 90 giây không được xác nhận lại (lỗi mạng, server không trả lời...)
    // thì coi là Offline, tránh giữ "Online" mãi dù người kia đã thoát.
    useEffect(() => {
        if (!hasLoaded) return;

        const clearStalePresence = () => {
            const now = Date.now();

            setChats((current) =>
                current.some(
                    (chat) =>
                        chat.online &&
                        now - (chat.onlineCheckedAt ?? 0) > 90000,
                )
                    ? current.map((chat) =>
                        chat.online &&
                        now - (chat.onlineCheckedAt ?? 0) > 90000
                            ? { ...chat, online: false }
                            : chat,
                    )
                    : current,
            );
        };

        clearStalePresence();
        const intervalId = window.setInterval(clearStalePresence, 10000);

        return () => window.clearInterval(intervalId);
    }, [hasLoaded]);

    // Chat đang mở: kiểm tra ưu tiên và thường xuyên hơn (1-1: người kia, phòng: các thành viên).
    const activeChat = chats.find((chat) => chat.id === activeId);
    const activeMembersKey =
        activeChat?.chatType === 1 ? (activeChat.members?.join("|") ?? "") : "";
    const activeTarget =
        activeChat?.chatType === 0
            ? activeChat.chatTarget || activeChat.name
            : "";

    useEffect(() => {
        if (!hasLoaded || (!activeMembersKey && !activeTarget)) return;

        let cancelled = false;
        const currentUser = getCurrentUser().trim().toLowerCase();
        const names = activeTarget ? [activeTarget] : activeMembersKey.split("|");

        const checkActive = () => {
            if (currentUser) applyPresence(currentUser, true);

            names
                .filter((name) => name.trim().toLowerCase() !== currentUser)
                .forEach((name) => {
                    checkUserOnline(name, 8000, true)
                        .then((online) => {
                            if (!cancelled) applyPresence(name, online);
                        })
                        .catch((error) => {
                            console.warn(
                                `Không kiểm tra được trạng thái của ${name}:`,
                                error,
                            );
                        });
                });
        };

        checkActive();
        // Chat 1-1 kiểm tra mỗi 5 giây, phòng nhiều thành viên thì thưa hơn để không nghẽn hàng đợi.
        const intervalId = window.setInterval(
            checkActive,
            activeTarget ? 5000 : 10000,
        );
        window.addEventListener("focus", checkActive);

        return () => {
            cancelled = true;
            window.clearInterval(intervalId);
            window.removeEventListener("focus", checkActive);
        };
    }, [hasLoaded, activeId, activeMembersKey, activeTarget]);

    useEffect(() => {
        if (!hasLoaded || !activeId) return;

        const selectedChat = chats.find((chat) => chat.id === activeId);
        if (!selectedChat) return;

        let cancelled = false;
        const startingMessageIds = new Set(
            selectedChat.messages.map((message) => message.id),
        );

        const loadHistory = async () => {
            setHistoryLoading(true);
            setHistoryError("");

            try {
                const user = getCurrentUser();
                const code = getLoginCode();

                if (!user || !code) {
                    throw new Error("Phiên đăng nhập đã hết hạn.");
                }

                await ensureSocketAuthenticated(user, code);

                const history = await getChatHistory(
                    selectedChat.chatTarget || selectedChat.name,
                    1,
                    10000,
                    selectedChat.chatType,
                );

                if (cancelled) return;

                const currentUser = user.trim().toLowerCase();
                const members =
                    selectedChat.chatType === 1
                        ? getGroupMembers(
                            history.own,
                            history.user,
                            user,
                        )
                        : undefined;

                const messages: Message[] = history.chatMess.map((item) => {
                    const date = new Date(item.createAt.replace(" ", "T"));
                    const time = Number.isNaN(date.getTime())
                        ? item.createAt
                        : date.toLocaleTimeString("vi-VN", {
                            hour: "2-digit",
                            minute: "2-digit",
                        });

                    return {
                        id: String(item.id),
                        text: item.mes,
                        sender: item.name,
                        incoming:
                            item.name.trim().toLowerCase() !== currentUser,
                        time,
                    };
                });

                const historyMessageIds = new Set(
                    messages.map((message) => message.id),
                );

                setChats((current) =>
                    current.map((chat) => {
                        if (chat.id !== selectedChat.id) return chat;

                        // Server chưa có tin nào thì giữ tin đang có trên máy, cập nhật thành viên nhóm.
                        if (messages.length === 0) {
                            return chat.chatType === 1
                                ? {
                                    ...chat,
                                    members: members ?? chat.members,
                                    owner: history.own?.trim() || chat.owner,
                                }
                                : chat;
                        }

                        // Giữ lại tin mới đến trong lúc API đang tải lịch sử.
                        const arrivedWhileLoading = chat.messages.filter(
                            (message) =>
                                !startingMessageIds.has(message.id) &&
                                !historyMessageIds.has(message.id),
                        );
                        const mergedMessages = [
                            ...messages,
                            ...arrivedWhileLoading,
                        ];
                        const latestMessage =
                            mergedMessages[mergedMessages.length - 1];

                        return {
                            ...chat,
                            members:
                                chat.chatType === 1
                                    ? members ?? chat.members
                                    : chat.members,
                            owner:
                                chat.chatType === 1
                                    ? history.own?.trim() || chat.owner
                                    : chat.owner,
                            messages: mergedMessages,
                            last_message:
                                latestMessage?.text ?? chat.last_message,
                            time: latestMessage?.time ?? chat.time,
                        };
                    }),
                );

                if (members) {
                    setPresenceVersion((version) => version + 1);
                }
            } catch (error) {
                if (!cancelled) {
                    setHistoryError(
                        error instanceof Error
                            ? error.message
                            : "Không tải được lịch sử tin nhắn.",
                    );
                }
            } finally {
                if (!cancelled) setHistoryLoading(false);
            }
        };

        void loadHistory();

        return () => {
            cancelled = true;
        };
    }, [activeId, hasLoaded]);

    // Nhận tin nhắn mới được máy chủ gửi qua WebSocket.
    useEffect(() => {
        const unsubscribe = onMessage((message) => {
            if (!message || typeof message !== "object") return;

            const response = message as SendChatSocketResponse;

            if (
                response.event !== "SEND_CHAT" ||
                response.status?.toLowerCase() !== "success"
            ) {
                return;
            }

            const data = response.data;

            if (
                !data ||
                typeof data.name !== "string" ||
                typeof data.to !== "string" ||
                typeof data.mes !== "string" ||
                (data.type !== 0 && data.type !== 1)
            ) {
                return;
            }

            const chatType: 0 | 1 = data.type === 1 ? 1 : 0;
            const senderName = data.name.trim();
            const recipientName = data.to.trim();
            const messageText = data.mes;

            const currentUser = getCurrentUser().trim().toLowerCase();
            const sender = senderName.toLowerCase();
            const recipient = recipientName.toLowerCase();

            // Tin mình gửi đã được guiTin thêm vào giao diện sau khi gửi thành công.
            if (!currentUser || sender === currentUser) return;

            // Tin nhắn 1-1 phải được gửi đến tài khoản đang đăng nhập.
            if (chatType === 0 && recipient !== currentUser) return;

            const target = chatType === 1 ? recipientName : senderName;
            const normalizedTarget = target.toLowerCase();

            if (!normalizedTarget) return;

            const now = new Date();
            const time = now.toLocaleTimeString("vi-VN", {
                hour: "2-digit",
                minute: "2-digit",
            });
            const timestamp = now.getTime();

            // Người đã xóa nhắn tin lại thì cho chat hiện lại.
            if (chatType === 0) unmarkChatDeleted(0, target);

            const incomingMessage: Message = {
                id: `ws-${timestamp}-${Math.random().toString(36).slice(2, 8)}`,
                text: messageText,
                incoming: true,
                sender: senderName,
                time,
            };

            setChats((current) => {
                const matchingChat = current.find(
                    (chat) =>
                        chat.chatType === chatType &&
                        [chat.chatTarget, chat.name].some(
                            (value) =>
                                value?.trim().toLowerCase() ===
                                normalizedTarget,
                        ),
                );

                if (matchingChat) {
                    return current.map((chat) =>
                        chat.id === matchingChat.id
                            ? {
                                ...chat,
                                online: true,
                                onlineCheckedAt: timestamp,
                                last_message: messageText,
                                time,
                                lastActivityAt: timestamp,
                                unread:
                                    chat.id === activeId
                                        ? 0
                                        : chat.unread + 1,
                                messages: [
                                    ...chat.messages,
                                    incomingMessage,
                                ],
                            }
                            : chat,
                    );
                }

                // Không tự tạo phòng lạ khi nhận broadcast từ phòng mình không có trong danh sách.
                if (chatType === 1) return current;

                const newChatId = `${chatType}-${target}`;
                const isActive = newChatId === activeId;

                const newChat: ChatWithMembers = {
                    id: newChatId,
                    chatType,
                    chatTarget: target,
                    name: target,
                    avatar_url: "https://i.pravatar.cc/100?img=1",
                    last_message: messageText,
                    time,
                    lastActivityAt: timestamp,
                    unread: isActive ? 0 : 1,
                    online: true,
                    onlineCheckedAt: timestamp,
                    messages: [incomingMessage],
                };

                return [newChat, ...current];
            });
        });

        return unsubscribe;
    }, [activeId]);

    const active = chats.find((chat) => chat.id === activeId);

    const chonChat = (id: string) => {
        setActiveId(id);
        setChats((current) =>
            current.map((chat) =>
                chat.id === id ? { ...chat, unread: 0 } : chat,
            ),
        );
    };

    const guiTin = async (text: string) => {
        if (!active) return;

        const cleanText = text.trim();
        if (!cleanText) return;

        const target = active.chatTarget || active.name;
        const type = active.chatType === 1 ? "room" : "people";

        try {
            await sendChat(type, target, cleanText);

            const time = new Date().toLocaleTimeString("vi-VN", {
                hour: "2-digit",
                minute: "2-digit",
            });

            const newMessage: Message = {
                id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
                text: cleanText,
                incoming: false,
                time,
            };

            setChats((current) =>
                current.map((chat) =>
                    chat.id === activeId
                        ? {
                            ...chat,
                            online:
                                chat.chatType === 1
                                    ? true
                                    : chat.online,
                            last_message: cleanText,
                            time,
                            lastActivityAt: Date.now(),
                            messages: [...chat.messages, newMessage],
                        }
                        : chat,
                ),
            );
        } catch (error) {
            window.alert(
                error instanceof Error
                    ? error.message
                    : "Không gửi được tin nhắn.",
            );
        }
    };

    const ghimChat = () =>
        setChats((current) =>
            current.map((chat) =>
                chat.id === activeId
                    ? { ...chat, pinned: !chat.pinned }
                    : chat,
            ),
        );

    const tatThongBao = () =>
        setChats((current) =>
            current.map((chat) =>
                chat.id === activeId
                    ? { ...chat, muted: !chat.muted }
                    : chat,
            ),
        );

    const xoaChat = () => {
        if (active) {
            markChatDeleted(
                active.chatType ?? 0,
                active.chatTarget || active.name,
            );
        }

        setChats((current) => {
            const remaining = current.filter(
                (chat) => chat.id !== activeId,
            );
            setActiveId(remaining[0]?.id ?? "");
            return remaining;
        });
        setShowInfo(false);
    };

    //Roi phong: goi OUT_ROOM, thanh cong moi go phong khoi danh sach.
    const outTheRoomChat = async () => {
        if (!active || active.chatType !== 1) return;

        try {
            await leaveRoom(active.chatTarget || active.name);
            xoaChat();
        } catch (error) {
            window.alert(
                error instanceof Error
                    ? error.message
                    : "Không thể rời phòng.",
            );
        }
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
                ) : active &&
                historyLoading &&
                active.messages.length === 0 ? (
                    <div className="conversation-empty">
                        Đang tải tin nhắn...
                    </div>
                ) : active &&
                historyError &&
                active.messages.length === 0 ? (
                    <div className="conversation-empty">{historyError}</div>
                ) : active ? (
                    <Conversation
                        chat={active}
                        onSend={guiTin}
                        onToggleInfo={() =>
                            setShowInfo((value) => !value)
                        }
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
                    onLeave={outTheRoomChat}
                />
            )}
        </div>
    );
};

export default GeneralApp;