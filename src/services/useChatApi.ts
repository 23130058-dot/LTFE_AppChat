import {
    ensureSocketAuthenticated, onMessage, send,
} from "./appChatSocket";
import { getCurrentUser, getLoginCode } from "./profileStorage";

//Cac ham goi API cua sv chat:
const REQUEST_EVENT = "CHAT_CHECK_USER_ONLINE";
const RESPONSE_EVENT = "CHECK_USER_ONLINE";

interface CheckOnlineResponse {
    status: string;
    event: string;
    data?: { status: boolean };
}

function requestCheckOnline(user: string, timeoutMs: number): Promise<boolean> {
    return new Promise((resolve, reject) => {
        const off = onMessage((msg) => {
            const res = msg as Partial<CheckOnlineResponse>;
            if (res?.event !== RESPONSE_EVENT) return; // tin khac, bo qua

            clearTimeout(timer);
            off();
            if (res.status === "success") resolve(Boolean(res.data?.status));
            else reject(new Error(`Kiem tra nguoi dung online that bai: ${JSON.stringify(res)}`));
        });

        const timer = setTimeout(() => {
            off();
            reject(new Error("Het thoi gian cho server tra loi"));
        }, timeoutMs);

        send({ action: "onchat", data: { event: REQUEST_EVENT, data: { user } } });
    });
}

//Phan hoi cua server khong kem ten user, nen phai gui lan luot tung yeu cau (xep hang) de khong bi nham ket qua cua nguoi nay sang nguoi kia.
let queue: Promise<unknown> = Promise.resolve();

export function checkUserOnline(
    user: string,
    timeoutMs = 5000,
): Promise<boolean> {
    const result = queue.then(async () => {
        const currentUser = getCurrentUser();
        const code = getLoginCode();

        if (!currentUser || !code) {
            throw new Error("Bạn cần đăng nhập để kiểm tra trạng thái online.");
        }

        await ensureSocketAuthenticated(currentUser, code);
        return requestCheckOnline(user.trim(), timeoutMs);
    });

    queue = result.catch(() => undefined);
    return result;
}

export interface UserChatSummary {
    name: string;
    type: 0 | 1;
    actionTime: string;
}

interface GetUserListResponse {
    status?: string;
    event?: string;
    data?: UserChatSummary[];
    mes?: string;
}

export function getUserList(timeoutMs = 5000): Promise<UserChatSummary[]> {
    return new Promise((resolve, reject) => {
        let timer: ReturnType<typeof setTimeout> | undefined;

        const unsubscribe = onMessage((message) => {
            const response = message as Partial<GetUserListResponse>;

            if (response.event !== "GET_USER_LIST") return;

            if (timer) clearTimeout(timer);
            unsubscribe();

            if (
                response.status === "success" &&
                Array.isArray(response.data)
            ) {
                resolve(response.data);
            } else {
                reject(
                    new Error(
                        response.mes || "Không lấy được danh sách cuộc trò chuyện.",
                    ),
                );
            }
        });

        timer = setTimeout(() => {
            unsubscribe();
            reject(
                new Error("Hết thời gian chờ danh sách cuộc trò chuyện."),
            );
        }, timeoutMs);

        send({
            action: "onchat",
            data: {
                event: "GET_USER_LIST",
                data: {},
            },
        });
    });
}

export interface ApiChatMessage {
    id: number | string;
    name: string;
    to: string;
    mes: string;
    createAt: string;
    type: number;
}

export interface ChatHistory {
    name: string;
    user: Array<{
        id: number | string;
        name: string;
    }>;
    chatMess: ApiChatMessage[];
}

interface ChatHistoryResponse {
    status?: string;
    event?: string;
    data?: ChatHistory;
    mes?: string;
}

let historyQueue: Promise<unknown> = Promise.resolve();

function requestChatHistory(
    name: string,
    page: number,
    timeoutMs: number,
): Promise<ChatHistory> {
    return new Promise((resolve, reject) => {
        let timer: ReturnType<typeof setTimeout> | undefined;

        const unsubscribe = onMessage((message) => {
            const response = message as Partial<ChatHistoryResponse>;

            // API có thể dùng GET_ROOM_CHAT_MES làm event khi trả lỗi.
            if (
                response.event !== "CHAT_PEOPLE_GET_MES" &&
                response.event !== "GET_ROOM_CHAT_MES"
            ) {
                return;
            }

            // Bỏ qua phản hồi lịch sử thuộc cuộc trò chuyện khác.
            if (response.data?.name && response.data.name !== name) {
                return;
            }

            if (timer) clearTimeout(timer);
            unsubscribe();

            if (
                response.status === "success" &&
                response.data &&
                Array.isArray(response.data.chatMess)
            ) {
                resolve(response.data);
            } else {
                reject(
                    new Error(
                        response.mes || `Không lấy được tin nhắn của ${name}.`,
                    ),
                );
            }
        });

        timer = setTimeout(() => {
            unsubscribe();
            reject(new Error("Hết thời gian chờ lịch sử tin nhắn."));
        }, timeoutMs);

        send({
            action: "onchat",
            data: {
                event: "CHAT_PEOPLE_GET_MES",
                data: {
                    name,
                    page,
                },
            },
        });
    });
}

export function getChatHistory(
    name: string,
    page = 1,
    timeoutMs = 5000,
): Promise<ChatHistory> {
    const request = historyQueue.then(() =>
        requestChatHistory(name, page, timeoutMs),
    );

    historyQueue = request.catch(() => undefined);

    return request;
}

interface JoinRoomResponse {
    status?: string;
    event?: string;
    data?: {
        name?: string;
    };
    mes?: string;
}

let joinRoomQueue: Promise<unknown> = Promise.resolve();

function requestJoinRoom(
    name: string,
    timeoutMs: number,
): Promise<void> {
    return new Promise((resolve, reject) => {
        let timer: ReturnType<typeof setTimeout> | undefined;

        const unsubscribe = onMessage((message) => {
            if (!message || typeof message !== "object") return;

            const response = message as Partial<JoinRoomResponse>;

            if (response.event !== "JOIN_ROOM") return;

            if (
                response.data?.name &&
                response.data.name.trim().toLowerCase() !== name.toLowerCase()
            ) {
                return;
            }

            if (timer) clearTimeout(timer);
            unsubscribe();

            if (response.status === "success") {
                resolve();
            } else {
                reject(
                    new Error(response.mes || "Không thể tham gia phòng."),
                );
            }
        });

        timer = setTimeout(() => {
            unsubscribe();
            reject(new Error("Hết thời gian chờ tham gia phòng."));
        }, timeoutMs);

        send({
            action: "onchat",
            data: {
                event: "JOIN_ROOM",
                data: {
                    name,
                },
            },
        });
    });
}

export function joinRoom(
    name: string,
    timeoutMs = 10000,
): Promise<void> {
    const roomName = name.trim();

    const request = joinRoomQueue.then(async () => {
        if (!roomName) {
            throw new Error("Vui lòng nhập tên phòng.");
        }

        const user = getCurrentUser();
        const code = getLoginCode();

        if (!user || !code) {
            throw new Error("Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.");
        }

        await ensureSocketAuthenticated(user, code);
        return requestJoinRoom(roomName, timeoutMs);
    });

    joinRoomQueue = request.catch(() => undefined);

    return request;
}

interface CreateRoomResponse {
    status?: string;
    event?: string;
    data?: {
        name?: string;
    };
    mes?: string;
}

let createRoomQueue: Promise<unknown> = Promise.resolve();

function requestCreateRoom(
    name: string,
    timeoutMs: number,
): Promise<void> {
    return new Promise((resolve, reject) => {
        let timer: ReturnType<typeof setTimeout> | undefined;

        const unsubscribe = onMessage((message) => {
            if (!message || typeof message !== "object") return;

            const response = message as Partial<CreateRoomResponse>;

            if (response.event !== "CREATE_ROOM") return;

            if (
                response.data?.name &&
                response.data.name.trim().toLowerCase() !== name.toLowerCase()
            ) {
                return;
            }

            if (timer) clearTimeout(timer);
            unsubscribe();

            if (response.status === "success") {
                resolve();
            } else {
                reject(
                    new Error(response.mes || "Không thể tạo phòng."),
                );
            }
        });

        timer = setTimeout(() => {
            unsubscribe();
            reject(new Error("Hết thời gian chờ tạo phòng."));
        }, timeoutMs);

        send({
            action: "onchat",
            data: {
                event: "CREATE_ROOM",
                data: {
                    name,
                },
            },
        });
    });
}

export function createRoom(
    name: string,
    timeoutMs = 10000,
): Promise<void> {
    const roomName = name.trim();

    const request = createRoomQueue.then(async () => {
        if (!roomName) {
            throw new Error("Vui lòng nhập tên phòng.");
        }

        const user = getCurrentUser();
        const code = getLoginCode();

        if (!user || !code) {
            throw new Error("Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.");
        }

        await ensureSocketAuthenticated(user, code);
        return requestCreateRoom(roomName, timeoutMs);
    });

    createRoomQueue = request.catch(() => undefined);

    return request;
}

type SendChatType = "people" | "room";

interface SendChatResponse {
    status?: string;
    event?: string;
    data?: {
        name?: string;
        to?: string;
        mes?: string;
        type?: number;
    };
    mes?: string;
}

let sendChatQueue: Promise<unknown> = Promise.resolve();

function requestSendChat(
    type: SendChatType,
    to: string,
    messageText: string,
    timeoutMs: number,
): Promise<void> {
    return new Promise((resolve, reject) => {
        const currentUser = getCurrentUser().trim().toLowerCase();
        const expectedType = type === "room" ? 1 : 0;
        let timer: ReturnType<typeof setTimeout> | undefined;

        const unsubscribe = onMessage((message) => {
            const response = message as Partial<SendChatResponse>;

            if (response.event !== "SEND_CHAT") return;

            if (response.status === "error") {
                if (timer) clearTimeout(timer);
                unsubscribe();
                reject(new Error(response.mes || "Gửi tin nhắn thất bại."));
                return;
            }

            const data = response.data;

            // Bỏ qua tin broadcast của người gửi khác.
            if (
                response.status !== "success" ||
                data?.name?.trim().toLowerCase() !== currentUser ||
                data.to !== to ||
                data.mes !== messageText ||
                data.type !== expectedType
            ) {
                return;
            }

            if (timer) clearTimeout(timer);
            unsubscribe();
            resolve();
        });

        timer = setTimeout(() => {
            unsubscribe();
            reject(new Error("Hết thời gian chờ phản hồi gửi tin nhắn."));
        }, timeoutMs);

        send({
            action: "onchat",
            data: {
                event: "SEND_CHAT",
                data: {
                    type,
                    to,
                    mes: messageText,
                },
            },
        });
    });
}

export function sendChat(
    type: SendChatType,
    to: string,
    messageText: string,
    timeoutMs = 10000,
): Promise<void> {
    const request = sendChatQueue.then(async () => {
        const user = getCurrentUser();
        const code = getLoginCode();

        if (!user || !code) {
            throw new Error("Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.");
        }

        await ensureSocketAuthenticated(user, code);

        return requestSendChat(type, to, messageText, timeoutMs);
    });

    sendChatQueue = request.catch(() => undefined);

    return request;
}