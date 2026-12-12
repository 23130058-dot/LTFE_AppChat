import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faUserGroup } from "@fortawesome/free-solid-svg-icons";
import type { ChatGroup, GroupMember } from "../../types/group";
import {
    checkUserOnline,
    getChatHistory,
} from "../../services/useChatApi";
import { ensureSocketAuthenticated } from "../../services/appChatSocket";
import { getCurrentUser, getLoginCode } from "../../services/profileStorage";
import "../../styles/group-details.scss";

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

// trang chi tiet phong chat

function GroupDetailsPage() {
    const { groupId } = useParams<{ groupId: string }>();
    const [room, setRoom] = useState<ChatGroup | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        let cancelled = false;

        const loadRoom = async () => {
            const roomName = groupId?.trim();

            if (!roomName) {
                setError("Không tìm thấy tên phòng chat.");
                setIsLoading(false);
                return;
            }

            setIsLoading(true);
            setError("");

            try {
                const currentUser = getCurrentUser().trim();
                const loginCode = getLoginCode();

                if (!currentUser || !loginCode) {
                    throw new Error(
                        "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.",
                    );
                }

                await ensureSocketAuthenticated(currentUser, loginCode);

                const history = await getChatHistory(
                    roomName,
                    1,
                    10000,
                    1,
                );

                if (cancelled) return;

                const normalizedCurrentUser = currentUser.toLowerCase();
                const ownerName = history.own?.trim() ?? "";
                const historyUsers =
                    history.user ??
                    (
                        history as typeof history & {
                            userList?: Array<{ name: string }>;
                        }
                    ).userList ??
                    [];

                const isMember =
                    ownerName.toLowerCase() === normalizedCurrentUser ||
                    historyUsers.some(
                        (member) =>
                            member.name.trim().toLowerCase() ===
                            normalizedCurrentUser,
                    );

                if (!isMember) {
                    throw new Error(
                        "Tài khoản hiện tại chưa tham gia phòng chat này.",
                    );
                }

                const memberMap = new Map<
                    string,
                    { username: string; role: "admin" | "member" }
                >();

                if (ownerName) {
                    memberMap.set(ownerName.toLowerCase(), {
                        username: ownerName,
                        role: "admin",
                    });
                }

                historyUsers.forEach((member) => {
                    const username = member.name.trim();
                    if (!username) return;

                    const key = username.toLowerCase();
                    const existing = memberMap.get(key);

                    memberMap.set(key, {
                        username,
                        role: existing?.role ?? "member",
                    });
                });

                const members: GroupMember[] = await Promise.all(
                    [...memberMap.values()].map(async (member) => {
                        let online = false;

                        try {
                            online = await checkUserOnline(
                                member.username,
                                5000,
                            );
                        } catch {
                            // Nếu API trạng thái không trả lời, vẫn hiện thành viên.
                        }

                        return {
                            id: member.username.toLowerCase(),
                            name: member.username,
                            username: member.username,
                            avatar_url: createInitialAvatar(
                                member.username,
                            ),
                            online,
                            role: member.role,
                        };
                    }),
                );

                if (cancelled) return;

                setRoom({
                    id: roomName,
                    name: history.name || roomName,
                    description: "Phòng chat bạn đã tham gia.",
                    memberCount: members.length,
                    onlineCount: members.filter(
                        (member) => member.online,
                    ).length,
                    members,
                });
            } catch (loadError) {
                if (!cancelled) {
                    setError(
                        loadError instanceof Error
                            ? loadError.message
                            : "Không tải được thông tin phòng chat.",
                    );
                }
            } finally {
                if (!cancelled) setIsLoading(false);
            }
        };

        void loadRoom();

        return () => {
            cancelled = true;
        };
    }, [groupId]);

    if (isLoading) {
        return (
            <main className="group-details-page">
                <p>Đang tải thông tin phòng chat...</p>
            </main>
        );
    }

    if (error || !room) {
        return (
            <main className="group-details-page">
                <h1>Không tải được phòng chat</h1>
                <p>{error || "Không tìm thấy phòng chat."}</p>
                <Link to="/friends">Quay lại danh bạ</Link>
            </main>
        );
    }

    return (
        <main className="group-details-page">
            <Link className="group-details-page__back" to="/friends">
                ← Quay lại danh sách phòng chat
            </Link>

            <header className="group-details-page__header">
                <div className="group-details-page__icon" aria-hidden="true">
                    <FontAwesomeIcon icon={faUserGroup} />
                </div>

                <div>
                    <h1>{room.name}</h1>
                    <p>{room.description}</p>
                    <span>
                        {room.memberCount} thành viên · {room.onlineCount} đang hoạt động
                    </span>
                </div>
            </header>

            <section className="group-details-page__members">
                <h2>Thành viên ({room.members.length})</h2>

                {room.members.length === 0 ? (
                    <p>Máy chủ chưa trả về danh sách thành viên.</p>
                ) : (
                    <ul>
                        {room.members.map((member) => (
                            <li className="group-member" key={member.id}>
                                <div className="group-member__avatar-wrap">
                                    <img
                                        src={member.avatar_url}
                                        alt={member.name}
                                        className="group-member__avatar"
                                    />

                                    <span
                                        className={`group-member__status ${
                                            member.online ? "is-online" : ""
                                        }`}
                                        aria-label={
                                            member.online
                                                ? "Đang hoạt động"
                                                : "Đang offline"
                                        }
                                    />
                                </div>

                                <div className="group-member__info">
                                    <strong>{member.name}</strong>
                                    <span>@{member.username}</span>
                                </div>

                                <span className="group-member__role">
                                    {member.role === "admin"
                                        ? "Quản trị viên"
                                        : "Thành viên"}
                                </span>
                            </li>
                        ))}
                    </ul>
                )}
            </section>
        </main>
    );
}

export default GroupDetailsPage;