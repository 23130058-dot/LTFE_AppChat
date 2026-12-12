import type { ReactNode } from "react";
import type { Message } from "../../types/chat";
import { getProfile } from "../../services/profileStorage";

interface Props {
    el: Message;
    group?: boolean;
}

function getInitials(name: string): string {
    const parts = name.trim().split(/\s+/).filter(Boolean);

    if (parts.length > 1) {
        return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
    }

    return name.trim().slice(0, 2).toUpperCase() || "?";
}

//Khung cua tin nhan tin nhan den thi se nam ben trai tin nhan gui di xe nam ben phai.
const Row = ({ el, group, children }: Props & { children: ReactNode }) => {
    // Trong phòng chat, tin của người khác hiện kèm avatar và tên người gửi.
    const showSender = Boolean(group && el.incoming && el.sender);
    const senderProfile = showSender ? getProfile(el.sender || "") : null;

    return (
        <div className={`msg-row ${el.incoming ? "in" : "out"}`}>
            {showSender &&
                (senderProfile?.avatarUrl ? (
                    <img
                        className="msg-avatar"
                        src={senderProfile.avatarUrl}
                        alt={el.sender || "Ảnh đại diện người gửi"}
                    />
                ) : (
                    <span
                        className="msg-avatar"
                        aria-label={`Ảnh đại diện ${el.sender}`}
                        style={{
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            background: "#fff0e6",
                            color: "#ff7900",
                            fontSize: "11px",
                            fontWeight: 700,
                        }}
                    >
                        {getInitials(el.sender || "")}
                    </span>
                ))}

            <div className="msg-col">
                {showSender && <span className="msg-sender">{el.sender}</span>}
                <div className={`msg ${el.incoming ? "in" : "out"}`}>{children}</div>
            </div>
        </div>
    );
};

const TextMsg = ({ el, group }: Props) => (
    <Row el={el} group={group}>
        <p>{el.text}</p>
    </Row>
);

const MediaMsg = ({ el, group }: Props) => (
    <Row el={el} group={group}>
        <img src={el.img} alt={el.text} className="msg-img" />
        <p>{el.text}</p>
    </Row>
);

const DocMsg = ({ el, group }: Props) => (
    <Row el={el} group={group}>
        <div className="msg-card doc">📄 Abstract.png</div>
        <p>{el.text}</p>
    </Row>
);

const LinkMsg = ({ el, group }: Props) => (
    <Row el={el} group={group}>
        <div className="msg-card">
            <img src={el.preview} alt={el.text} className="msg-img" />
            <a href="https://www.youtube.com" target="_blank">
                www.youtube.com
            </a>
        </div>
        <p>{el.text}</p>
    </Row>
);

const ReplyMsg = ({ el, group }: Props) => (
    <Row el={el} group={group}>
        <div className="msg-card quote">{el.text}</div>
        <p>{el.reply}</p>
    </Row>
);

const Timeline = ({ el }: Props) => (
    <div className="timeline">
        <hr />
        <span>{el.text}</span>
        <hr />
    </div>
);

export { Timeline, TextMsg, MediaMsg, DocMsg, LinkMsg, ReplyMsg };