import type { ReactNode } from "react";
import type { Message } from "../../types/chat";

interface Props {
    el: Message;
    group?: boolean;
}

//Khung cua tin nhan tin nhan den thi se nam ben trai tin nhan gui di xe nam ben phai.
const Row = ({ el, group, children }: Props & { children: ReactNode }) => {
    // Trong phòng chat, tin của người khác hiện kèm avatar và tên người gửi.
    const showSender = Boolean(group && el.incoming && el.sender);

    return (
        <div className={`msg-row ${el.incoming ? "in" : "out"}`}>
            {showSender && (
                <img
                    className="msg-avatar"
                    src={`https://i.pravatar.cc/100?u=${encodeURIComponent(el.sender ?? "")}`}
                    alt={el.sender}
                />
            )}
            <div className="msg-col">
                {showSender && <span className="msg-sender">{el.sender}</span>}
                <div className={`msg ${el.incoming ? "in" : "out"}`}>
                    {children}
                </div>
            </div>
        </div>
    );
};

function renderTextWithLinks(text: string): ReactNode[] {
    const parts = text.split(/(https?:\/\/[^\s<>"']+)/gi);

    return parts.map((part, index) => {
        if (!/^https?:\/\//i.test(part)) {
            return <span key={`text-${index}`}>{part}</span>;
        }

        const url = part.replace(/[.,!?;:)\]}]+$/g, "");
        const trailingPunctuation = part.slice(url.length);

        return (
            <span key={`link-${index}`}>
                <a href={url} target="_blank" rel="noreferrer">
                    {url}
                </a>
                {trailingPunctuation}
            </span>
        );
    });
}

const TextMsg = ({ el, group }: Props) => (
    <Row el={el} group={group}>
        <p>{renderTextWithLinks(el.text)}</p>
    </Row>
);

const MediaMsg = ({ el, group }: Props) => (
    <Row el={el} group={group}>
        {el.img && (
            <img src={el.img} alt={el.text || "Ảnh đã gửi"} className="msg-img" />
        )}
        {el.text && <p>{el.text}</p>}
    </Row>
);

const DocMsg = ({ el, group }: Props) => {
    const fileName = el.fileName || el.text || "Tệp đính kèm";

    return (
        <Row el={el} group={group}>
            <div className="msg-card doc">
                {el.fileUrl ? (
                    <a
                        href={el.fileUrl}
                        target="_blank"
                        rel="noreferrer"
                        download={fileName}
                    >
                        📄 {fileName}
                    </a>
                ) : (
                    <span>📄 {fileName}</span>
                )}
            </div>
        </Row>
    );
};

const LinkMsg = ({ el, group }: Props) => {
    const url =
        el.linkUrl ||
        el.text.match(/https?:\/\/[^\s<>"']+/i)?.[0] ||
        "";

    return (
        <Row el={el} group={group}>
            <div className="msg-card">
                {el.preview && (
                    <img
                        src={el.preview}
                        alt={el.text || "Xem trước liên kết"}
                        className="msg-img"
                    />
                )}
                {url ? (
                    <a href={url} target="_blank" rel="noreferrer">
                        {url}
                    </a>
                ) : (
                    <span>{el.text}</span>
                )}
            </div>
        </Row>
    );
};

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