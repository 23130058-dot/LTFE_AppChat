import type { ChatGroup } from "../../types/group";
import GroupCard from "./GroupCard";

interface GroupListProps {
    groups: ChatGroup[];
    onOpen: (group: ChatGroup) => void;
}

// danh sach cac phong chat

function GroupList({ groups, onOpen }: GroupListProps) {
    if (groups.length === 0) {
        return (
            <p className="group-list__empty">
                Bạn chưa tham gia phòng chat nào.
            </p>
        );
    }

    return (
        <div className="group-list">
            {groups.map((group) => (
                <GroupCard
                    key={group.id}
                    group={group}
                    onOpen={onOpen}
                />
            ))}
        </div>
    );
}

export default GroupList;