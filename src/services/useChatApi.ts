import { onMessage, send } from "./appChatSocket.ts";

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

export function checkUserOnline(user: string, timeoutMs = 5000): Promise<boolean> {
    const result = queue.then(() => requestCheckOnline(user, timeoutMs));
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