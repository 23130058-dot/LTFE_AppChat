import { ensureSocketAuthenticated, onMessage, send, isSocketAuthenticated, disconnect} from "./appChatSocket";
import { clearCurrentUser, clearLoginCode, getCurrentUser, getLoginCode, } from "./profileStorage";

//Cac ham goi API cua sv chat:
const CHECK_USER_ONLINE_REQUEST = "CHAT_CHECK_USER_ONLINE";
const CHECK_USER_ONLINE_RESPONSE = "CHECK_USER_ONLINE";

const EXIST_REQUEST = "CHECK_USER_EXIST";
const EXIST_RESPONSE = "CHECK_USER_EXIST";

interface CheckOnlineResponse {
    status: string;
    event: string;
    data?: { status: boolean };
}

function requestCheckOnline(user: string, timeoutMs: number): Promise<boolean> {
    return new Promise((resolve, reject) => {
        const off = onMessage((msg) => {
            const res = msg as Partial<CheckOnlineResponse>;
            if (res?.event !== CHECK_USER_ONLINE_RESPONSE) return; // tin khac, bo qua

            clearTimeout(timer);
            off();
            if (res.status === "success") {
                const value = res.data?.status as unknown;
                console.log("[CheckOnline]", user, JSON.stringify(res.data));
                resolve(value === true || value === "true");
            }
            else reject(new Error(`Kiem tra nguoi dung online that bai: ${JSON.stringify(res)}`));
        });

        const timer = setTimeout(() => {
            off();
            reject(new Error("Het thoi gian cho server tra loi"));
        }, timeoutMs);

        send({ action: "onchat", data: { event: CHECK_USER_ONLINE_REQUEST, data: { user } } });
    });
}

//Phan hoi cua server khong kem ten user, nen phai gui lan luot tung yeu cau (xep hang) de khong bi nham ket qua cua nguoi nay sang nguoi kia.
interface OnlineTask {
    user: string;
    timeoutMs: number;
    waiters: Array<{
        resolve: (value: boolean) => void;
        reject: (reason: unknown) => void;
    }>;
}

const onlineTasks: OnlineTask[] = [];
let onlineRunning = false;

async function runOnlineTasks(): Promise<void> {
    if (onlineRunning) return;
    onlineRunning = true;

    try {
        while (onlineTasks.length > 0) {
            const task = onlineTasks.shift()!;

            try {
                const currentUser = getCurrentUser();
                const code = getLoginCode();

                if (!currentUser || !code) {
                    throw new Error("Bạn cần đăng nhập để kiểm tra trạng thái online.");
                }

                await ensureSocketAuthenticated(currentUser, code);
                const online = await requestCheckOnline(task.user, task.timeoutMs);
                task.waiters.forEach((waiter) => waiter.resolve(online));
            } catch (error) {
                task.waiters.forEach((waiter) => waiter.reject(error));
            }
        }
    } finally {
        onlineRunning = false;
    }
}

// priority = true: yêu cầu được xếp lên đầu hàng đợi (dùng cho chat đang mở).
// Cùng một user đang chờ trong hàng đợi thì dùng chung một yêu cầu.
export function checkUserOnline(
    user: string,
    timeoutMs = 5000,
    priority = false,
): Promise<boolean> {
    return new Promise((resolve, reject) => {
        const cleanUser = user.trim();
        const waiter = { resolve, reject };
        const existing = onlineTasks.find(
            (task) => task.user.toLowerCase() === cleanUser.toLowerCase(),
        );

        if (existing) {
            existing.waiters.push(waiter);

            if (priority) {
                onlineTasks.splice(onlineTasks.indexOf(existing), 1);
                onlineTasks.unshift(existing);
            }
        } else {
            const task: OnlineTask = {
                user: cleanUser,
                timeoutMs,
                waiters: [waiter],
            };

            if (priority) onlineTasks.unshift(task);
            else onlineTasks.push(task);
        }

        void runOnlineTasks();
    });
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
    own?: string;
    user: Array<{
        id: number | string;
        name: string;
    }>;
    chatMess: ApiChatMessage[];
}

interface ChatHistoryResponse {
    status?: string;
    event?: string;
    data?: ChatHistory | ApiChatMessage[];
    mes?: string;
}

let historyQueue: Promise<unknown> = Promise.resolve();

function requestChatHistory(
    name: string,
    page: number,
    timeoutMs: number,
    requestEvent: string,
): Promise<ChatHistory> {
    return new Promise((resolve, reject) => {
        let timer: ReturnType<typeof setTimeout> | undefined;

        const unsubscribe = onMessage((message) => {
            const response = message as Partial<ChatHistoryResponse>;

            // API có thể dùng GET_ROOM_CHAT_MES làm event khi trả lỗi.
            if (
                response.event !== "CHAT_PEOPLE_GET_MES" &&
                response.event !== "GET_PEOPLE_CHAT_MES" &&
                response.event !== "GET_ROOM_CHAT_MES" &&
                response.event !== "ACTION_NOT_EXIT"
            ) {
                return;
            }

            // Server không có event này: báo lỗi ngay để thử event khác.
            if (response.event === "ACTION_NOT_EXIT") {
                if (timer) clearTimeout(timer);
                unsubscribe();
                reject(new Error(response.mes || "Server không hỗ trợ event này."));
                return;
            }

            console.log("[ChatHistory] Phản hồi gốc:", requestEvent, JSON.stringify(response));

            const data = response.data;
            const target = name.trim().toLowerCase();

            // Bỏ qua phản hồi lịch sử thuộc cuộc trò chuyện khác.
            // Phòng trả về object có name; chat 1-1 trả về mảng tin nhắn.
            if (!Array.isArray(data) && data?.name && data.name !== name) {
                return;
            }

            if (
                Array.isArray(data) &&
                data.length > 0 &&
                !data.some(
                    (item) =>
                        item.name?.trim().toLowerCase() === target ||
                        item.to?.trim().toLowerCase() === target,
                )
            ) {
                return;
            }

            if (timer) clearTimeout(timer);
            unsubscribe();

            if (response.status === "success" && Array.isArray(data)) {
                // Chat 1-1: server trả thẳng mảng tin nhắn.
                resolve({ name, user: [], chatMess: data });
            } else if (
                response.status === "success" &&
                data &&
                !Array.isArray(data) &&
                Array.isArray(data.chatMess)
            ) {
                resolve(data);
            } else if (
                response.status === "success" &&
                data &&
                !Array.isArray(data) &&
                Array.isArray(
                    (data as unknown as { chatData?: ApiChatMessage[] }).chatData,
                )
            ) {
                // Phòng trả về chủ phòng (own), thành viên (userList) và tin nhắn (chatData).
                const room = data as unknown as {
                    own?: string;
                    userList?: ChatHistory["user"];
                    chatData: ApiChatMessage[];
                };
                resolve({
                    name,
                    own: room.own,
                    user: room.userList ?? data.user ?? [],
                    chatMess: room.chatData,
                });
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
                event: requestEvent,
                data: {
                    name,
                    page,
                },
            },
        });
    });
}

// Tên event lấy lịch sử có thể khác với bảng API, nên thử lần lượt các event phù hợp.
const HISTORY_EVENTS = [
    "CHAT_PEOPLE_GET_MES",
    "GET_PEOPLE_CHAT_MES",
    "GET_ROOM_CHAT_MES",
];

export function getChatHistory(
    name: string,
    page = 1,
    timeoutMs = 5000,
    chatType?: 0 | 1,
): Promise<ChatHistory> {
    const request = historyQueue.then(async () => {
        // Phòng dùng GET_ROOM_CHAT_MES, chat 1-1 dùng GET_PEOPLE_CHAT_MES.
        // Không thử event 1-1 cho phòng vì server có thể trả mảng rỗng thay vì lỗi.
        const events =
            chatType === 1
                ? ["GET_ROOM_CHAT_MES", "CHAT_PEOPLE_GET_MES"]
                : chatType === 0
                    ? ["GET_PEOPLE_CHAT_MES", "CHAT_PEOPLE_GET_MES"]
                    : HISTORY_EVENTS;
        let lastError: unknown = new Error("Không lấy được lịch sử tin nhắn.");

        for (const requestEvent of events) {
            try {
                const rawHistory = await requestChatHistory(
                    name,
                    page,
                    timeoutMs,
                    requestEvent,
                );
                // Sắp xếp theo id tăng dần: tin cũ ở trên, tin mới ở dưới dù server trả thứ tự nào.
                const history: ChatHistory = {
                    ...rawHistory,
                    chatMess: [...rawHistory.chatMess].sort(
                        (a, b) => (Number(a.id) || 0) - (Number(b.id) || 0),
                    ),
                };
                console.log(
                    "[ChatHistory] Event chạy được:",
                    requestEvent,
                    "| chat:",
                    name,
                    "| số tin:",
                    history.chatMess.length,
                );
                return history;
            } catch (error) {
                console.warn("[ChatHistory] Event lỗi:", requestEvent, error);
                lastError = error;
            }
        }

        throw lastError;
    });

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

            console.log("[SendChat] Phản hồi:", JSON.stringify(response));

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

        // Server có thể không phản hồi lại cho người gửi: không có lỗi sau 1,5 giây thì coi là đã gửi.
        timer = setTimeout(() => {
            unsubscribe();
            resolve();
        }, Math.min(timeoutMs, 1500));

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

function requestCheckExist(user: string, timeoutMs: number): Promise<boolean> {
    return new Promise((resolve, reject) => {
        const off = onMessage((msg) => {
            const res = msg as Partial<CheckOnlineResponse> & { mes?: string };

            // Server không hiểu event gửi đi: báo lỗi ngay thay vì chờ hết giờ.
            if (res?.event === "ACTION_NOT_EXIT") {
                clearTimeout(timer);
                off();
                reject(new Error(res.mes || "Server không hỗ trợ event này."));
                return;
            }

            if (res?.event !== EXIST_RESPONSE) return;

            console.log("[CheckUserExist] Phản hồi gốc:", JSON.stringify(res));

            clearTimeout(timer);
            off();

            if (res.status === "success") {
                const value = res.data?.status as unknown;
                resolve(value === true || value === "true");
            } else {
                reject(new Error(res.mes || "Không kiểm tra được người dùng. Vui lòng thử lại."));
            }
        });

        const timer = setTimeout(() => {
            off();
            reject(new Error("Hết thời gian chờ server trả lời."));
        }, timeoutMs);

        send({ action: "onchat", data: { event: EXIST_REQUEST, data: { user } } });
    });
}

// Hàng đợi riêng cho CHECK_USER_EXIST để không phải chờ sau hàng loạt yêu cầu kiểm tra online.
let existQueue: Promise<unknown> = Promise.resolve();

export function checkUserExist(user: string, timeoutMs = 5000): Promise<boolean> {
    const result = existQueue.then(async () => {
        const currentUser = getCurrentUser();
        const code = getLoginCode();
        if (!currentUser || !code) throw new Error("Bạn cần đăng nhập.");
        await ensureSocketAuthenticated(currentUser, code);
        return requestCheckExist(user.trim(), timeoutMs);
    });
    existQueue = result.catch(() => undefined);
    return result;
}

//OUT_ROOM: roi khoi phong chat. Chu phong (owner) khong the tu roi
interface OutRoomResponse {
    status?: string;
    event?: string;
    data?: { mes?: string };
    mes?: string;
}

let outRoomQueue: Promise<unknown> = Promise.resolve();

function requestOutRoom(name: string, timeoutMs: number): Promise<void> {
    return new Promise((resolve, reject) => {
        let timer: ReturnType<typeof setTimeout> | undefined;

        const unsubscribe = onMessage((message) => {
            if (!message || typeof message !== "object") return;

            const response = message as Partial<OutRoomResponse>;

            if (response.event !== "OUT_ROOM") return;

            if (timer) clearTimeout(timer);
            unsubscribe();

            if (response.status === "success") {
                resolve();
            } else {
                reject(new Error(response.mes || "Không thể rời phòng."));
            }
        });

        timer = setTimeout(() => {
            unsubscribe();
            reject(new Error("Hết thời gian chờ để rời phòng."));
        }, timeoutMs);

        send({
            action: "onchat",
            data: {
                event: "OUT_ROOM",
                data: { name },
            },
        });
    });
}

export function leaveRoom(name: string, timeoutMs = 10000): Promise<void> {
    const roomName = name.trim();

    const request = outRoomQueue.then(async () => {
        if (!roomName) {
            throw new Error("Thiếu tên phòng.");
        }

        const user = getCurrentUser();
        const code = getLoginCode();

        if (!user || !code) {
            throw new Error("Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.");
        }

        await ensureSocketAuthenticated(user, code);
        return requestOutRoom(roomName, timeoutMs);
    });

    outRoomQueue = request.catch(() => undefined);

    return request;
}

//LOGOUT: bao server giai phong phien, sau do xoa du lieu dang nhap o may nay.
//Du server loi hay mat mang thi van dang xuat o phia client (khong bao gio throw).
function requestLogout(timeoutMs: number): Promise<void> {
    return new Promise((resolve) => {
        const unsubscribe = onMessage((message) => {
            const response = message as { event?: string };
            if (response?.event !== "LOGOUT") return;

            clearTimeout(timer);
            unsubscribe();
            resolve();
        });

        const timer = setTimeout(() => {
            unsubscribe();
            resolve();
        }, timeoutMs);

        send({ action: "onchat", data: { event: "LOGOUT" } });
    });
}

export async function logout(timeoutMs = 3000): Promise<void> {
    try {
        if (isSocketAuthenticated()) {
            await requestLogout(timeoutMs);
        }
    } finally {
        clearLoginCode();
        clearCurrentUser();
        disconnect();
    }
}