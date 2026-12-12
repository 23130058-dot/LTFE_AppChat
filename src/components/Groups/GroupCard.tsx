import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faUserGroup } from "@fortawesome/free-solid-svg-icons";
import type { ChatGroup } from "../../types/group";

interface GroupCardProps {
    group: ChatGroup;
    onOpen: (group: ChatGroup) => void;
}
// the group nam trong trang friend

function GroupCard({ group, onOpen }: GroupCardProps) {
    const hasMemberCount = group.memberCount > 0;

    return (
        <article className="group-card">
            <div className="group-card__icon" aria-hidden="true">
                <FontAwesomeIcon icon={faUserGroup} />
            </div>

            <div className="group-card__info">
                <h3 className="group-card__name">{group.name}</h3>
                <p className="group-card__members">
                    {hasMemberCount
                        ? `${group.memberCount} thành viên · ${group.onlineCount} đang hoạt động`
                        : "Phòng chat đã tham gia"}
                </p>
            </div>

            <button
                className="group-card__button"
                type="button"
                onClick={() => onOpen(group)}
            >
                Mở phòng
            </button>
        </article>
    );
}

export default GroupCard;