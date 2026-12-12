import { useEffect, useState, type FormEvent } from "react";
import { Alert, Button, Stack, TextField } from "@mui/material";
import { useNavigate } from "react-router-dom";
import { friends } from "../../data/friends";
import { groups } from "../../data/groups";
import type { Friend } from "../../types/friend";
import type { ChatGroup } from "../../types/group";
import FriendSearch from "../../components/Friends/FriendSearch";
import FriendsList from "../../components/Friends/FriendList";
import GroupList from "../../components/Groups/GroupList";
import {
    checkUserExist,
    checkUserOnline,
    createRoom,
    joinRoom,
} from "../../services/useChatApi";
import "../../styles/friends-page.scss";

type ActiveTab = "friends" | "groups";

//trang ban be cua app tro chuyen

function FriendsPage() {
    const [activeTab, setActiveTab] = useState<ActiveTab>("friends");
    const [searchText, setSearchText] = useState("");
    const [notice, setNotice] = useState("");
    const [onlineByUsername, setOnlineByUsername] = useState<
        Record<string, boolean>
    >({});
    const [onlineError, setOnlineError] = useState("");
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
    const navigate = useNavigate();

    useEffect(() => {
        let cancelled = false;

        const loadOnlineStatuses = async () => {
            const results = await Promise.allSettled(
                friends.map(async (friend) => ({
                    username: friend.username,
                    online: await checkUserOnline(friend.username),
                })),
            );

            if (cancelled) return;

            const statuses: Record<string, boolean> = {};
            let hasError = false;

            results.forEach((result) => {
                if (result.status === "fulfilled") {
                    statuses[result.value.username] = result.value.online;
                } else {
                    hasError = true;
                }
            });

            setOnlineByUsername(statuses);
            setOnlineError(
                hasError
                    ? "Không tải được trạng thái của một số bạn bè từ máy chủ."
                    : "",
            );
        };

        void loadOnlineStatuses();

        return () => {
            cancelled = true;
        };
    }, []);

    const friendsWithStatus = friends.map((friend) => ({
        ...friend,
        online: onlineByUsername[friend.username] ?? friend.online,
    }));

    const normalizedSearch = searchText.trim().toLowerCase();

    const filteredFriends = friendsWithStatus.filter((friend) =>
        `${friend.name} ${friend.username}`
            .toLowerCase()
            .includes(normalizedSearch)
    );

    const handleOpenFriend = (friend: Friend) => {
        setNotice("");
        navigate("/app", {
            state: { selectedFriend: friend },
        });
    };

    const handleOpenGroup = (group: ChatGroup) => {
        setNotice("");
        navigate(`/groups/${group.id}`);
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
                setNewChatError(`Người dùng “${username}” không tồn tại, vui lòng thử lại.`);
                return;
            }

            let online = false;
            try {
                online = await checkUserOnline(username);
            } catch {
                // Không lấy được trạng thái online thì vẫn cho mở chat.
            }

            const known = friends.find((friend) => friend.username === username);

            handleOpenFriend(
                known ?? {
                    id: username,
                    chatId: username,
                    name: username,
                    username,
                    avatar_url: `https://i.pravatar.cc/100?u=${encodeURIComponent(username)}`,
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
        } catch (error) {
            setJoinRoomError(
                error instanceof Error
                    ? error.message
                    : "Không thể tham gia phòng.",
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
        } catch (error) {
            setCreateRoomError(
                error instanceof Error
                    ? error.message
                    : "Không thể tạo phòng.",
            );
        } finally {
            setIsCreatingRoom(false);
        }
    };

    const selectTab = (tab: ActiveTab) => {
        setActiveTab(tab);
        setNotice("");
        setJoinRoomError("");
        setCreateRoomError("");
    };

    return (
        <section className="friends-page">
            <header className="friends-page__header">
                <div>
                    <h1>Bạn bè</h1>
                    <p>Xem bạn bè và các nhóm của bạn.</p>
                </div>

                <span>{friends.length} bạn bè</span>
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
                    Bạn bè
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
                    Nhóm
                    <span>{groups.length}</span>
                </button>
            </div>

            {notice && (
                <p className="friends-page__notice" role="status">
                    {notice}
                </p>
            )}

            {activeTab === "friends" ? (
                <div
                    id="friends-panel"
                    role="tabpanel"
                    aria-labelledby="friends-tab"
                >
                    {onlineError && (
                        <p className="friends-page__notice" role="status">
                            {onlineError}
                        </p>
                    )}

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
                            label="Tên người dùng "
                            placeholder="Nhập chính xác tên của người cần nhắn"
                            value={newChatUser}
                            onChange={(event) =>
                                setNewChatUser(event.target.value)}
                            required
                        />

                        <Button
                            type="submit"
                            variant="contained"
                            disabled={isCheckingUser}>
                            {isCheckingUser ? "Đang kiểm tra..." : "Nhắn tin"}
                        </Button>
                    </Stack>

                    {newChatError && (
                        <Alert severity="error" sx={{ mb: 2 }}>
                            {newChatError}
                        </Alert>
                    )}

                    <h2>Danh sách bạn bè</h2>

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
                    <h2>Nhóm của bạn</h2>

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
                            {isJoiningRoom
                                ? "Đang tham gia..."
                                : "Tham gia"}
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
                                    onClick={() => navigate("/app")}
                                >
                                    Mở chat
                                </Button>
                            }
                        >
                            Đã tham gia phòng “{joinedRoomName}”.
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
                            {isCreatingRoom
                                ? "Đang tạo..."
                                : "Tạo phòng"}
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
                                    onClick={() => navigate("/app")}
                                >
                                    Mở chat
                                </Button>
                            }
                        >
                            Đã tạo phòng “{createdRoomName}”.
                        </Alert>
                    )}

                    <GroupList
                        groups={groups}
                        onOpen={handleOpenGroup}
                    />
                </div>
            )}
        </section>
    );
}

export default FriendsPage;