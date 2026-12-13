export type MsgSubtype = "text" | "img" | "doc" | "link" | "reply" | "divider";

export interface Message {
    id: string;
    text: string;
    incoming: boolean;
    sender?: string;
    time: string;
    subtype?: MsgSubtype;
    img?: string;
    preview?: string;
    reply?: string;
    fileName?: string;
    fileUrl?: string;
    mimeType?: string;
    linkUrl?: string;
}

export interface Chat {
    id: string;
    name: string;
    avatar_url: string;
    last_message: string;
    time: string;
    unread: number;
    online: boolean;
    onlineCheckedAt?: number;
    pinned?: boolean;
    chatTarget?: string;
    muted?: boolean;
    messages: Message[];
    chatType?: 0 | 1;
    lastActivityAt?: number;
    members?: string[];
    owner?: string;
    memberOnline?: Record<string, boolean>;

}