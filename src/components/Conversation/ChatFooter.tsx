import { useState } from "react";
import { PaperPlaneTilt, Smiley } from "phosphor-react";
import EmojiPicker from "emoji-picker-react";

interface Props {
    onSend: (text: string) => void;
}

const ChatFooter = ({ onSend }: Props) => {
    const [text, setText] = useState("");
    const [showEmoji, setShowEmoji] = useState(false);

    const gui = () => {
        if (text.trim() === "") return;
        onSend(text);
        setText("");
        setShowEmoji(false);
    };

    // Bam vao emoji thi them vao cuoi tin dang soan (bang van mo de chon tiep)
    const addEmoji = (emoji: string) => {
        setText((current) => current + emoji);
    };

    return (
        <footer className="chat-footer">
            {showEmoji && (
                <div className="emoji-panel">
                    <EmojiPicker onEmojiClick={(data) => addEmoji(data.emoji)}
                                 width={320}
                                 height={400}
                                 lazyLoadEmojis
                    />
                </div>
            )}

            <input
                className="chat-input"
                placeholder="Nhập tin nhắn..."
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && gui()}
            />

            <button type="button" className={`icon-btn ${showEmoji ? "active" : ""}`} onClick={() => setShowEmoji((open) => !open)}
                    title="Chọn biểu tượng cảm xúc"
                    aria-label="Chọn biểu tượng cảm xúc"
            >
                <Smiley size={26} />
            </button>

            <button className="send-btn" onClick={gui}>
                <PaperPlaneTilt color="#fff" size={22} />
            </button>
        </footer>
    );
};
export default ChatFooter;
