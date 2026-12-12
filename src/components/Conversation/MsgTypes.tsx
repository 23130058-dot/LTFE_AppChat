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
                <div className={`msg ${el.incoming ? "in" : "out"}`}>{children}</div>
            </div>
        </div>
    );
};
const TextMsg = ({ el, group }: Props) => (
    <Row el={el} group={group}><p>{el.text}</p></Row>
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
            <a href="https://www.youtube.com" target="_blank">www.youtube.com</a>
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
        <hr /><span>{el.text}</span><hr />
    </div>
);

export { Timeline, TextMsg, MediaMsg, DocMsg, LinkMsg, ReplyMsg };