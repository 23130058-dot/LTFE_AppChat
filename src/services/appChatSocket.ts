import { getCurrentUser, getLoginCode, setLoginCode } from './profileStorage';

const SOCKET_URL = import.meta.env.VITE_CHAT_WS_URL || 'wss://chat.longapp.io.vn/chat/chat';

type SocketListener = (data: unknown) => void;
type SocketResponse = {
    status?: string;
    event?: string;
    data?: unknown;
    mes?: string;
    message?: string;
    error?: string;
};

export type AuthEvent =
    | "LOGIN"
    | "REGISTER"
    | "FORGOT_PASSWORD"
    | "RESET_PASSWORD"
    | "CHANGE_PASSWORD"
    | "RE_LOGIN";

let socket: WebSocket | null = null;
let manualClose = false;
let authenticated = false;
let authenticatedUser = "";
let authQueue: Promise<unknown> = Promise.resolve();
let reloginAttempt: {
    user: string;
    code: string;
    promise: Promise<SocketResponse>;
} | null = null;
// Đã từng đăng nhập trong phiên này: nếu socket rớt rồi tự nối lại thì phải RE_LOGIN lại.
let hasSession = false;

const messageListeners = new Set<SocketListener>();
const openListeners = new Set<() => void>();
const pendingMessages: string[] = [];

function normalizeUsername(username: string): string {
    return username.trim().toLowerCase();
}

function flushPendingMessages(): void {
    if (!isSocketAuthenticated() || !socket) return;

    while (
        pendingMessages.length > 0 &&
        socket.readyState === WebSocket.OPEN
        ) {
        socket.send(pendingMessages.shift()!);
    }
}

/** Tạo hoặc lấy kết nối WebSocket dùng chung của ứng dụng. */
export function connect(): WebSocket {
    if (
        socket &&
        (socket.readyState === WebSocket.OPEN ||
            socket.readyState === WebSocket.CONNECTING)
    ) {
        return socket;
    }

    manualClose = false;
    authenticated = false;
    authenticatedUser = "";

    const currentSocket = new WebSocket(SOCKET_URL);
    socket = currentSocket;

    currentSocket.onopen = () => {
        console.log('Đã kết nối AppChatSocket');

        openListeners.forEach((listener) => listener());

        // Nối lại sau khi mất kết nối: server coi socket mới là chưa đăng nhập nên không gửi tin về.
        if (hasSession) {
            const user = getCurrentUser();
            const code = getLoginCode();

            if (user && code) {
                ensureSocketAuthenticated(user, code)
                    .then(() => flushPendingMessages())
                    .catch((error) => {
                        console.warn('Không đăng nhập lại được sau khi nối lại:', error);
                    });
            } else {
                pendingMessages.length = 0;
            }
        }
    };

    currentSocket.onmessage = (message) => {
        let data: unknown = message.data;

        try {
            data = JSON.parse(String(message.data));
        } catch {
            // Giữ nguyên dữ liệu nếu máy chủ không gửi JSON.
        }

        messageListeners.forEach((listener) => listener(data));
    };

    currentSocket.onerror = () => {
        console.error('Lỗi kết nối WebSocket:', SOCKET_URL);
    };

    currentSocket.onclose = () => {
        if (socket !== currentSocket) return;

        socket = null;
        authenticated = false;
        authenticatedUser = "";

        if (!manualClose) {
            window.setTimeout(() => connect(), 5000);
        }
    };

    return currentSocket;
}

/** Đóng kết nối khi người dùng chủ động đăng xuất hoặc rời ứng dụng. */
export function disconnect(): void {
    manualClose = true;
    authenticated = false;
    authenticatedUser = "";
    hasSession = false;
    reloginAttempt = null;
    pendingMessages.length = 0;
    socket?.close();
    socket = null;
}

/** Cho biết socket hiện tại đã xác thực trong phiên kết nối này hay chưa. */
export function isSocketAuthenticated(user?: string): boolean {
    if (!authenticated || socket?.readyState !== WebSocket.OPEN) {
        return false;
    }

    if (!user) return true;

    return authenticatedUser === normalizeUsername(user);
}

/** Gửi dữ liệu thông thường qua kết nối WebSocket dùng chung. */
export function send(payload: unknown): void {
    const message = JSON.stringify(payload);
    const currentSocket = connect();

    if (
        currentSocket.readyState === WebSocket.OPEN &&
        isSocketAuthenticated()
    ) {
        currentSocket.send(message);
    } else {
        pendingMessages.push(message);
    }
}

/** Đăng ký nhận dữ liệu từ máy chủ. Trả về hàm hủy đăng ký. */
export function onMessage(listener: SocketListener): () => void {
    messageListeners.add(listener);
    return () => messageListeners.delete(listener);
}

/** Đăng ký sự kiện khi WebSocket kết nối thành công. */
export function onOpen(listener: () => void): () => void {
    openListeners.add(listener);
    return () => openListeners.delete(listener);
}

function getResponseMessage(response: SocketResponse, event: AuthEvent): string {
    return (
        response.mes ||
        response.message ||
        response.error ||
        `${event} thất bại. Vui lòng thử lại.`
    );
}

function sendAuthRequest(
    event: AuthEvent,
    data: Record<string, unknown>,
): Promise<SocketResponse> {
    return new Promise((resolve, reject) => {
        connect();

        let completed = false;

        let unsubscribeMessage = () => {};
        let unsubscribeOpen = () => {};

        const timeoutId = window.setTimeout(() => {
            finish(() => reject(
                new Error('Máy chủ không phản hồi. Vui lòng thử lại.')
            ));
        }, 15000);

        function cleanup() {
            window.clearTimeout(timeoutId);
            unsubscribeMessage();
            unsubscribeOpen();
        }

        function finish(callback: () => void) {
            if (completed) return;
            completed = true;
            cleanup();
            callback();
        }

        function handleMessage(message: unknown) {
            console.log('[AppChatSocket] Received:', message);

            if (!message || typeof message !== 'object') return;

            const raw = message as SocketResponse;
            const status = raw.status?.toLowerCase();
            const responseEvent = raw.event;

            if (responseEvent !== event) return;

            if (!status) {
                console.warn('Phản hồi không có status hợp lệ:', message);
                return;
            }

            if (status === 'success') {
                finish(() => resolve(raw));
                return;
            }

            if (['error', 'failed', 'failure'].includes(status)) {
                finish(() => reject(
                    new Error(getResponseMessage(raw, event))
                ));
            }
        }

        function sendRequest() {
            if (completed) return;

            const activeSocket = connect();

            if (activeSocket.readyState !== WebSocket.OPEN) {
                return;
            }

            const payload = {
                action: 'onchat',
                data: {
                    event,
                    data,
                },
            };

            console.log('[AppChatSocket] Sending:', payload);

            activeSocket.send(JSON.stringify(payload));
            unsubscribeOpen();
        }

        unsubscribeMessage = onMessage(handleMessage);
        unsubscribeOpen = onOpen(sendRequest);

        if (connect().readyState === WebSocket.OPEN) {
            sendRequest();
        }
    });
}

/**
 * Gửi sự kiện xác thực qua AppChatSocket.
 * Các yêu cầu xác thực được xếp hàng để tránh ghép nhầm phản hồi.
 */
export function requestAuth(
    event: AuthEvent,
    data: Record<string, unknown>,
): Promise<SocketResponse> {
    if (event === "LOGIN") {
        authenticated = false;
        authenticatedUser = "";
        pendingMessages.length = 0;
    }

    const request = authQueue.then(async () => {
        const response = await sendAuthRequest(event, data);

        if (event === "LOGIN" || event === "RE_LOGIN") {
            const requestUser =
                typeof data.user === "string"
                    ? normalizeUsername(data.user)
                    : normalizeUsername(getCurrentUser());

            authenticated = Boolean(requestUser);
            authenticatedUser = requestUser;
            hasSession = Boolean(requestUser);

            const responseData = response.data as
                | { RE_LOGIN_CODE?: unknown }
                | undefined;
            const newCode = responseData?.RE_LOGIN_CODE;

            if (
                event === "RE_LOGIN" &&
                typeof newCode === "string" &&
                newCode
            ) {
                setLoginCode(newCode, requestUser);
            }

            flushPendingMessages();
        }

        return response;
    });

    authQueue = request.catch(() => undefined);
    return request;
}

/** Đảm bảo socket đã đăng nhập; gộp các lần gọi đồng thời (React StrictMode). */
export function ensureSocketAuthenticated(
    user: string,
    code: string,
): Promise<SocketResponse> {
    const normalizedUser = normalizeUsername(user);

    if (isSocketAuthenticated(normalizedUser)) {
        return Promise.resolve({ status: "success", event: "RE_LOGIN" });
    }

    if (!normalizedUser || !code) {
        return Promise.reject(
            new Error("Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại."),
        );
    }

    if (
        reloginAttempt?.user === normalizedUser &&
        reloginAttempt.code === code
    ) {
        return reloginAttempt.promise;
    }

    if (authenticatedUser && authenticatedUser !== normalizedUser) {
        authenticated = false;
        authenticatedUser = "";
        pendingMessages.length = 0;
    }

    const promise = requestAuth("RE_LOGIN", {
        user,
        code,
    }).finally(() => {
        if (reloginAttempt?.promise === promise) {
            reloginAttempt = null;
        }
    });

    reloginAttempt = {
        user: normalizedUser,
        code,
        promise,
    };

    return promise;
}