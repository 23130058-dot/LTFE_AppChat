import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { Alert, Button, Stack, TextField } from "@mui/material";
import { useNavigate } from "react-router-dom";
import type { Chat } from "../../types/chat";
import type { Friend } from "../../types/friend";
import type { ChatGroup, GroupMember } from "../../types/group";
import FriendSearch from "../../components/Friends/FriendSearch";
import FriendsList from "../../components/Friends/FriendList";
import GroupList from "../../components/Groups/GroupList";
import {
    checkUserExist,
    checkUserOnline,
    createRoom,
    getChatHistory,
    getUserList,
    joinRoom,
} from "../../services/useChatApi";
import { ensureSocketAuthenticated } from "../../services/appChatSocket";
import { getCurrentUser, getLoginCode } from "../../services/profileStorage";
import "../../styles/friends-page.scss";

type ActiveTab = "friends" | "groups";

interface CachedChat {
    id?: string;
    name?: string;
    chatTarget?: string;
    chatType?: number | string;
    online?: boolean;
    members?: unknown[];
}

interface CachedChatState {
    chats?: CachedChat[];
}

interface SavedChatState {
    chats: Chat[];
    activeId: string;
}

function createInitialAvatar(name: string): string {
    const initials =
        name
            .trim()
            .split(/\s+/)
            .filter(Boolean)
            .slice(-2)
            .map((part) => part[0])
            .join("")
            .toUpperCase() || "U";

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

function readCachedChats(username: string): CachedChat[] {
    try {
        const key = `appchat:conversations:${username.trim().toLowerCase()}`;
        const raw = localStorage.getItem(key);
        if (!raw) return [];

        const parsed = JSON.parse(raw) as CachedChatState;
        return Array.isArray(parsed.chats) ? parsed.chats : [];
    } catch (error) {
        console.warn("Không đọc được danh sách chat đã lưu:", error);
        return [];
    }
}

function getCachedMemberName(member: unknown): string {
    if (typeof member === "string") return member.trim();

    if (member && typeof member === "object") {
        const value = member as { username?: unknown; name?: unknown };

        if (typeof value.username === "string") {
            return value.username.trim();
        }

        if (typeof value.name === "string") {
            return value.name.trim();
        }
    }

    return "";
}

function mapCachedChats(
    cachedChats: CachedChat[],
): { friends: Friend[]; groups: ChatGroup[] } {
    const friends = new Map<string, Friend>();
    const groups = new Map<string, ChatGroup>();

    cachedChats.forEach((chat) => {
        const type = Number(chat.chatType);
        const name = chat.name?.trim();
        const target = chat.chatTarget?.trim() || name;

        if (!name || !target) return;

        if (type === 0) {
            const key = target.toLowerCase();

            friends.set(key, {
                id: chat.id || `0-${target}`,
                chatId: target,
                name,
                username: target,
                avatar_url: createInitialAvatar(name),
                online: chat.online === true,
            });
        }

        if (type === 1) {
            const memberNames = Array.isArray(chat.members)
                ? chat.members.map(getCachedMemberName).filter(Boolean)
                : [];

            const members: GroupMember[] = memberNames.map((memberName) => ({
                id: memberName.toLowerCase(),
                name: memberName,
                username: memberName,
                avatar_url: createInitialAvatar(memberName),
                online: false,
                role: "member",
            }));

            groups.set(target.toLowerCase(), {
                id: target,
                name,
                description: "Phòng chat đang tham gia.",
                memberCount: members.length,
                onlineCount: 0,
                members,
            });
        }
    });

    return {
        friends: [...friends.values()],
        groups: [...groups.values()],
    };
}

function getGroupMemberNames(
    owner: string | undefined,
    users: Array<{ name: string }> | undefined,
    currentUser: string,
): Array<{ username: string; role: "admin" | "member" }> {
    const memberMap = new Map<
        string,
        { username: string; role: "admin" | "member" }
    >();

    const ownerName = owner?.trim();

    if (ownerName) {
        memberMap.set(ownerName.toLowerCase(), {
            username: ownerName,
            role: "admin",
        });
    }

    (users ?? []).forEach((member) => {
        const username = member.name?.trim();
        if (!username) return;

        const key = username.toLowerCase();
        const existing = memberMap.get(key);

        memberMap.set(key, {
            username,
            role: existing?.role ?? "member",
        });
    });

    const normalizedCurrentUser = currentUser.trim().toLowerCase();

    if (
        normalizedCurrentUser &&
        !memberMap.has(normalizedCurrentUser)
    ) {
        memberMap.set(normalizedCurrentUser, {
            username: currentUser.trim(),
            role: "member",
        });
    }

    return [...memberMap.values()];
}

//trang ban be cua app tro chuyen

function FriendsPage() {
    const [activeTab, setActiveTab] = useState<ActiveTab>("friends");
    const [searchText, setSearchText] = useState("");
    const [friends, setFriends] = useState<Friend[]>([]);
    const [groups, setGroups] = useState<ChatGroup[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [loadError, setLoadError] = useState("");
    const [loadWarning, setLoadWarning] = useState("");

    const [roomName, setRoomName] = useState("");
    const [isJoiningRoom, setIsJoiningRoom] = useState(false);
    const [joinRoomError, setJoinRoomError] = useState("");
    const [joinedRoomName, setJoinedRoomName] = useState("");

    const [newRoomName, setNewRoomName] = useState("");
    const [isCreatingRoom, setIsCreatingRoom] = useState(false);
    const [createRoomError, setCreateRoomError] = useState("");
    const [createdRoomName, setCreatedRoomName] = useState("");

    const [newChatUser, setNewChatUser] = useState("");
    const [isCheckingUser, setIsCheckingUser] = useState(false);
    const [newChatError, setNewChatError] = useState("");

    const loadSequence = useRef(0);
    const navigate = useNavigate();

    const loadCurrentChats = async (showLoading = true) => {
        const requestId = ++loadSequence.current;

        if (showLoading) setIsLoading(true);
        setLoadError("");
        setLoadWarning("");

        try {
            const currentUser = getCurrentUser().trim();
            const loginCode = getLoginCode();

            if (!currentUser || !loginCode) {
                throw new Error(
                    "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.",
                );
            }

            // Hiện ngay danh sách chat đã được GeneralApp lưu theo tài khoản.
            const cached = mapCachedChats(readCachedChats(currentUser));
            const friendMap = new Map(
                cached.friends.map((friend) => [
                    friend.username.toLowerCase(),
                    friend,
                ]),
            );
            const groupMap = new Map(
                cached.groups.map((group) => [
                    group.id.toLowerCase(),
                    group,
                ]),
            );

            setFriends([...friendMap.values()]);
            setGroups([...groupMap.values()]);

            await ensureSocketAuthenticated(currentUser, loginCode);

            const userChats = await getUserList(10000);
            const normalizedCurrentUser = currentUser.toLowerCase();
            const onlineCache = new Map<string, Promise<boolean>>();
            let historyFailures = 0;

            const getOnlineStatus = (username: string): Promise<boolean> => {
                const cleanUsername = username.trim();
                const key = cleanUsername.toLowerCase();

                if (!onlineCache.has(key)) {
                    onlineCache.set(
                        key,
                        checkUserOnline(cleanUsername, 5000).catch(() => false),
                    );
                }

                return onlineCache.get(key)!;
            };

            for (const item of userChats) {
                if (requestId !== loadSequence.current) return;

                const target = String(item.name ?? "").trim();
                const itemType = Number(item.type);
                const normalizedTarget = target.toLowerCase();

                if (!target || normalizedTarget === normalizedCurrentUser) {
                    continue;
                }

                try {
                    if (itemType === 0) {
                        const history = await getChatHistory(
                            target,
                            1,
                            5000,
                            0,
                        );

                        // Chỉ hiện người có lịch sử chat 1-1 với tài khoản hiện tại.
                        const hasConversation = history.chatMess.some(
                            (message) => {
                                const sender = message.name
                                    .trim()
                                    .toLowerCase();
                                const recipient = message.to
                                    .trim()
                                    .toLowerCase();

                                return (
                                    (sender === normalizedCurrentUser &&
                                        recipient === normalizedTarget) ||
                                    (sender === normalizedTarget &&
                                        recipient === normalizedCurrentUser)
                                );
                            },
                        );

                        if (!hasConversation) continue;

                        friendMap.set(normalizedTarget, {
                            id: `0-${target}`,
                            chatId: target,
                            name: target,
                            username: target,
                            avatar_url: createInitialAvatar(target),
                            online: await getOnlineStatus(target),
                        });
                    } else if (itemType === 1) {
                        const history = await getChatHistory(
                            target,
                            1,
                            5000,
                            1,
                        );

                        const historyUsers =
                            history.user ??
                            (
                                history as typeof history & {
                                    userList?: Array<{ name: string }>;
                                }
                            ).userList ??
                            [];

                        const ownerName = history.own?.trim().toLowerCase();
                        const isCurrentUserMember =
                            ownerName === normalizedCurrentUser ||
                            historyUsers.some(
                                (member) =>
                                    member.name.trim().toLowerCase() ===
                                    normalizedCurrentUser,
                            );

                        // GET_USER_LIST có thể trả phòng người khác; chỉ hiện phòng mình tham gia.
                        if (!isCurrentUserMember) continue;

                        const rawMembers = getGroupMemberNames(
                            history.own,
                            historyUsers,
                            currentUser,
                        );

                        const members: GroupMember[] = await Promise.all(
                            rawMembers.map(async (member) => ({
                                id: member.username.toLowerCase(),
                                name: member.username,
                                username: member.username,
                                avatar_url: createInitialAvatar(
                                    member.username,
                                ),
                                online: await getOnlineStatus(
                                    member.username,
                                ),
                                role: member.role,
                            })),
                        );

                        groupMap.set(normalizedTarget, {
                            id: target,
                            name: target,
                            description: "Phòng chat đang tham gia.",
                            memberCount: members.length,
                            onlineCount: members.filter(
                                (member) => member.online,
                            ).length,
                            members,
                        });
                    }
                } catch (error) {
                    historyFailures += 1;
                    console.warn(
                        `Không tải được dữ liệu phòng/chat ${target}:`,
                        error,
                    );
                }
            }

            if (requestId !== loadSequence.current) return;

            setFriends(
                [...friendMap.values()].sort((a, b) =>
                    a.name.localeCompare(b.name, "vi"),
                ),
            );
            setGroups(
                [...groupMap.values()].sort((a, b) =>
                    a.name.localeCompare(b.name, "vi"),
                ),
            );

            if (historyFailures > 0) {
                setLoadWarning(
                    "Một số cuộc trò chuyện hoặc phòng chat chưa tải được thông tin từ máy chủ.",
                );
            }
        } catch (error) {
            if (requestId === loadSequence.current) {
                setLoadError(
                    error instanceof Error
                        ? error.message
                        : "Không tải được danh sách trò chuyện.",
                );
            }
        } finally {
            if (requestId === loadSequence.current) {
                setIsLoading(false);
            }
        }
    };

    useEffect(() => {
        void loadCurrentChats();

        return () => {
            loadSequence.current += 1;
        };
    }, []);

    const normalizedSearch = searchText.trim().toLowerCase();

    const filteredFriends = friends.filter((friend) =>
        `${friend.name} ${friend.username}`
            .toLowerCase()
            .includes(normalizedSearch),
    );

    const handleOpenFriend = (friend: Friend) => {
        navigate("/app", {
            state: { selectedFriend: friend },
        });
    };

    const openRoomInGeneralApp = (roomName: string) => {
        const cleanRoomName = roomName.trim();
        if (!cleanRoomName) return;

        const username = getCurrentUser().trim().toLowerCase() || "guest";
        const storageKey = `appchat:conversations:${username}`;

        let savedState: SavedChatState = {
            chats: [],
            activeId: "",
        };

        try {
            const raw = localStorage.getItem(storageKey);

            if (raw) {
                const parsed = JSON.parse(raw) as Partial<SavedChatState>;

                savedState = {
                    chats: Array.isArray(parsed.chats)
                        ? parsed.chats
                        : [],
                    activeId:
                        typeof parsed.activeId === "string"
                            ? parsed.activeId
                            : "",
                };
            }
        } catch (error) {
            console.warn("Không đọc được chat đã lưu:", error);
        }

        let roomChat = savedState.chats.find(
            (chat) =>
                chat.chatType === 1 &&
                [chat.chatTarget, chat.name].some(
                    (value) =>
                        value?.trim().toLowerCase() ===
                        cleanRoomName.toLowerCase(),
                ),
        );

        if (!roomChat) {
            roomChat = {
                id: `1-${cleanRoomName}`,
                chatType: 1,
                chatTarget: cleanRoomName,
                name: cleanRoomName,
                avatar_url: createInitialAvatar(cleanRoomName),
                last_message: "",
                time: "",
                unread: 0,
                online: false,
                messages: [],
            };

            savedState.chats = [roomChat, ...savedState.chats];
        }

        localStorage.setItem(
            storageKey,
            JSON.stringify({
                ...savedState,
                activeId: roomChat.id,
            }),
        );

        navigate("/app");
    };

    const handleOpenRoom = (room: ChatGroup) => {
        openRoomInGeneralApp(room.id);
    };

    //Kiem tra username co ton tai (CHECK_USER_EXIST) roi moi mo chat 1-1.
    const handleStartNewChat = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();

        const username = newChatUser.trim();
        if (!username) return;

        setIsCheckingUser(true);
        setNewChatError("");

        try {
            const exists = await checkUserExist(username);

            if (!exists) {
                setNewChatError(
                    `Người dùng “${username}” không tồn tại, vui lòng thử lại.`,
                );
                return;
            }

            let online = false;

            try {
                online = await checkUserOnline(username);
            } catch {
                // Không lấy được trạng thái online thì vẫn cho mở chat.
            }

            const knownFriend = friends.find(
                (friend) =>
                    friend.username.toLowerCase() === username.toLowerCase(),
            );

            handleOpenFriend(
                knownFriend ?? {
                    id: `0-${username}`,
                    chatId: username,
                    name: username,
                    username,
                    avatar_url: createInitialAvatar(username),
                    online,
                },
            );

            setNewChatUser("");
        } catch (error) {
            setNewChatError(
                error instanceof Error
                    ? error.message
                    : "Không thể kiểm tra người dùng.",
            );
        } finally {
            setIsCheckingUser(false);
        }
    };

    const addRoomToList = (name: string) => {
        const cleanName = name.trim();
        if (!cleanName) return;

        setGroups((current) => {
            if (
                current.some(
                    (room) =>
                        room.name.toLowerCase() === cleanName.toLowerCase(),
                )
            ) {
                return current;
            }

            return [
                {
                    id: cleanName,
                    name: cleanName,
                    description: "Phòng chat đang tham gia.",
                    memberCount: 0,
                    onlineCount: 0,
                    members: [],
                },
                ...current,
            ];
        });
    };

    const handleJoinRoom = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();

        const normalizedRoomName = roomName.trim();
        if (!normalizedRoomName) return;

        setIsJoiningRoom(true);
        setJoinRoomError("");
        setJoinedRoomName("");
        setCreateRoomError("");
        setCreatedRoomName("");

        try {
            await joinRoom(normalizedRoomName);
            setJoinedRoomName(normalizedRoomName);
            setRoomName("");
            addRoomToList(normalizedRoomName);
            void loadCurrentChats(false);
        } catch (error) {
            setJoinRoomError(
                error instanceof Error
                    ? error.message
                    : "Không thể tham gia phòng chat.",
            );
        } finally {
            setIsJoiningRoom(false);
        }
    };

    const handleCreateRoom = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();

        const normalizedRoomName = newRoomName.trim();
        if (!normalizedRoomName) return;

        setIsCreatingRoom(true);
        setCreateRoomError("");
        setCreatedRoomName("");
        setJoinRoomError("");
        setJoinedRoomName("");

        try {
            await createRoom(normalizedRoomName);
            setCreatedRoomName(normalizedRoomName);
            setNewRoomName("");
            addRoomToList(normalizedRoomName);
            void loadCurrentChats(false);
        } catch (error) {
            setCreateRoomError(
                error instanceof Error
                    ? error.message
                    : "Không thể tạo phòng chat.",
            );
        } finally {
            setIsCreatingRoom(false);
        }
    };

    const selectTab = (tab: ActiveTab) => {
        setActiveTab(tab);
        setJoinRoomError("");
        setCreateRoomError("");
    };

    return (
        <section className="friends-page">
            <header className="friends-page__header">
                <div>
                    <h1>Danh bạ</h1>
                    <p>
                        Các cuộc trò chuyện cá nhân và phòng chat bạn đã tham gia.
                    </p>
                </div>

                <span>
                    {friends.length} cá nhân · {groups.length} phòng chat
                </span>
            </header>

            <div
                className="friends-page__tabs"
                role="tablist"
                aria-label="Danh bạ"
            >
                <button
                    id="friends-tab"
                    className={activeTab === "friends" ? "active" : ""}
                    type="button"
                    role="tab"
                    aria-selected={activeTab === "friends"}
                    aria-controls="friends-panel"
                    onClick={() => selectTab("friends")}
                >
                    Trò chuyện cá nhân
                    <span>{friends.length}</span>
                </button>

                <button
                    id="groups-tab"
                    className={activeTab === "groups" ? "active" : ""}
                    type="button"
                    role="tab"
                    aria-selected={activeTab === "groups"}
                    aria-controls="groups-panel"
                    onClick={() => selectTab("groups")}
                >
                    Phòng chat
                    <span>{groups.length}</span>
                </button>
            </div>

            {loadError && (
                <Alert severity="error" sx={{ mb: 2 }}>
                    {loadError}
                </Alert>
            )}

            {loadWarning && (
                <Alert severity="warning" sx={{ mb: 2 }}>
                    {loadWarning}
                </Alert>
            )}

            {isLoading && (
                <Alert severity="info" sx={{ mb: 2 }}>
                    Đang tải danh sách trò chuyện...
                </Alert>
            )}

            {activeTab === "friends" ? (
                <div
                    id="friends-panel"
                    role="tabpanel"
                    aria-labelledby="friends-tab"
                >
                    <FriendSearch
                        value={searchText}
                        onChange={setSearchText}
                    />

                    <h3>Nhắn tin cho người mới</h3>

                    <Stack
                        component="form"
                        direction={{ xs: "column", sm: "row" }}
                        spacing={2}
                        onSubmit={handleStartNewChat}
                        sx={{ mb: 2 }}
                    >
                        <TextField
                            fullWidth
                            label="Tên người dùng"
                            placeholder="Nhập chính xác tên người cần nhắn"
                            value={newChatUser}
                            onChange={(event) =>
                                setNewChatUser(event.target.value)
                            }
                            required
                        />

                        <Button
                            type="submit"
                            variant="contained"
                            disabled={isCheckingUser}
                        >
                            {isCheckingUser ? "Đang kiểm tra..." : "Nhắn tin"}
                        </Button>
                    </Stack>

                    {newChatError && (
                        <Alert severity="error" sx={{ mb: 2 }}>
                            {newChatError}
                        </Alert>
                    )}

                    <h2>Người đã trò chuyện</h2>

                    <FriendsList
                        friends={filteredFriends}
                        onMessage={handleOpenFriend}
                    />
                </div>
            ) : (
                <div
                    id="groups-panel"
                    role="tabpanel"
                    aria-labelledby="groups-tab"
                >
                    <h2>Phòng chat bạn đã tham gia</h2>

                    <h3>Tham gia phòng chat</h3>

                    <Stack
                        component="form"
                        direction={{ xs: "column", sm: "row" }}
                        spacing={2}
                        onSubmit={handleJoinRoom}
                        sx={{ mb: 2 }}
                    >
                        <TextField
                            fullWidth
                            label="Tên phòng"
                            placeholder="Nhập chính xác tên phòng trên server"
                            value={roomName}
                            onChange={(event) =>
                                setRoomName(event.target.value)
                            }
                            required
                        />

                        <Button
                            type="submit"
                            variant="contained"
                            disabled={isJoiningRoom}
                        >
                            {isJoiningRoom ? "Đang tham gia..." : "Tham gia"}
                        </Button>
                    </Stack>

                    {joinRoomError && (
                        <Alert severity="error" sx={{ mb: 2 }}>
                            {joinRoomError}
                        </Alert>
                    )}

                    {joinedRoomName && (
                        <Alert
                            severity="success"
                            sx={{ mb: 2 }}
                            action={
                                <Button
                                    color="inherit"
                                    size="small"
                                    onClick={() =>
                                        openRoomInGeneralApp(joinedRoomName)
                                    }
                                >
                                    Mở phòng
                                </Button>
                            }
                        >
                            Đã tham gia phòng chat “{joinedRoomName}”.
                        </Alert>
                    )}

                    <h3>Tạo phòng chat</h3>

                    <Stack
                        component="form"
                        direction={{ xs: "column", sm: "row" }}
                        spacing={2}
                        onSubmit={handleCreateRoom}
                        sx={{ mb: 2 }}
                    >
                        <TextField
                            fullWidth
                            label="Tên phòng mới"
                            placeholder="Nhập tên phòng muốn tạo"
                            value={newRoomName}
                            onChange={(event) =>
                                setNewRoomName(event.target.value)
                            }
                            required
                        />

                        <Button
                            type="submit"
                            variant="contained"
                            disabled={isCreatingRoom}
                        >
                            {isCreatingRoom ? "Đang tạo..." : "Tạo phòng"}
                        </Button>
                    </Stack>

                    {createRoomError && (
                        <Alert severity="error" sx={{ mb: 2 }}>
                            {createRoomError}
                        </Alert>
                    )}

                    {createdRoomName && (
                        <Alert
                            severity="success"
                            sx={{ mb: 2 }}
                            action={
                                <Button
                                    color="inherit"
                                    size="small"
                                    onClick={() =>
                                        openRoomInGeneralApp(createdRoomName)
                                    }
                                >
                                    Mở phòng
                                </Button>
                            }
                        >
                            Đã tạo phòng chat “{createdRoomName}”.
                        </Alert>
                    )}

                    <GroupList
                        groups={groups}
                        onOpen={handleOpenRoom}
                    />
                </div>
            )}
        </section>
    );
}

export default FriendsPage;