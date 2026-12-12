import { useEffect, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {faComments, faMessage, faUserGroup, faGear, faSun, faMoon, faRightFromBracket,} from "@fortawesome/free-solid-svg-icons";
import "./Sidebar.scss";
import { NavLink, useNavigate } from "react-router-dom";
import { logout } from "../../../services/useChatApi";
import {getCurrentProfile, getCurrentUser, PROFILE_UPDATED_EVENT,} from "../../../services/profileStorage";

function Sidebar() {
    const [isDarkMode, setIsDarkMode] = useState(() =>
        localStorage.getItem("chat-theme") === "dark"
    );
    const [isLoggingOut, setIsLoggingOut] = useState(false);
    const [profile, setProfile] = useState(() => getCurrentProfile());
    const navigate = useNavigate();

    useEffect(() => {
        document.documentElement.setAttribute("data-theme", isDarkMode ? "dark" : "light");
        localStorage.setItem("chat-theme", isDarkMode ? "dark" : "light");
    }, [isDarkMode]);

    useEffect(() => {
        const refreshProfile = () => {
            setProfile(getCurrentProfile());
        };

        window.addEventListener(PROFILE_UPDATED_EVENT, refreshProfile);
        window.addEventListener("storage", refreshProfile);

        return () => {
            window.removeEventListener(PROFILE_UPDATED_EVENT, refreshProfile);
            window.removeEventListener("storage", refreshProfile);
        };
    }, []);

    const handleLogout = async () => {
        if (isLoggingOut) return;
        if (!window.confirm("Bạn có muốn đăng xuất?")) return;

        setIsLoggingOut(true);
        await logout();
        navigate("/auth/login", { replace: true });
    };

    const avatarName = profile?.name || getCurrentUser();
    const initials =
        avatarName
            .split(/\s+/)
            .filter(Boolean)
            .slice(-2)
            .map((word) => word[0])
            .join("")
            .toUpperCase() || "U";

    return (
        <aside className="sidebar">
            {/*logo*/}
            <div className="sidebar__logo">
                <FontAwesomeIcon icon={faComments} />
            </div>

            {/*navigation*/}
            <nav className="sidebar__navigation">
                <NavLink
                    to="/app"
                    className={({ isActive }) =>
                        `sidebar__nav-item ${isActive ? "active" : ""}`
                    }
                    title="Chat"
                >
                    <FontAwesomeIcon icon={faMessage} />
                </NavLink>

                <NavLink
                    to="/friends"
                    className={({ isActive }) =>
                        `sidebar__nav-item ${isActive ? "active" : ""}`
                    }
                    title="Bạn bè"
                >
                    <FontAwesomeIcon icon={faUserGroup} />
                </NavLink>

                <div className="sidebar__divider"></div>

                <NavLink
                    to="/settings"
                    className={({ isActive }) =>
                        `sidebar__nav-item ${isActive ? "active" : ""}`
                    }
                    title="Cài đặt"
                >
                    <FontAwesomeIcon icon={faGear} />
                </NavLink>
            </nav>

            {/* Bottom actions */}
            <div className="sidebar__bottom">
                {/* Theme Switch */}
                <button
                    className={`sidebar__theme-switch ${isDarkMode ? "dark" : ""}`}
                    onClick={() => setIsDarkMode(!isDarkMode)}
                    title="Chuyển đổi giao diện"
                    aria-label="Chuyển đổi giao diện"
                    aria-pressed={isDarkMode}
                >
                    <span className="sidebar__theme-icon">
                        <FontAwesomeIcon icon={faSun} />
                    </span>

                    <span className="sidebar__theme-icon">
                        <FontAwesomeIcon icon={faMoon} />
                    </span>

                    <span className="sidebar__theme-thumb"></span>
                </button>

                {/* Logout */}
                <button
                    className="sidebar__nav-item"
                    onClick={handleLogout}
                    disabled={isLoggingOut}
                    title="Đăng xuất"
                    aria-label="Đăng xuất"
                >
                    <FontAwesomeIcon icon={faRightFromBracket} />
                </button>

                {/* User Avatar */}
                <button
                    className="sidebar__avatar"
                    title={profile?.name || "Tài khoản của tôi"}
                    aria-label={profile?.name || "Tài khoản của tôi"}
                >
                    {profile?.avatarUrl ? (
                        <img
                            src={profile.avatarUrl}
                            alt=""
                            aria-hidden="true"
                            style={{
                                width: "100%",
                                height: "100%",
                                borderRadius: "50%",
                                objectFit: "cover",
                            }}
                        />
                    ) : (
                        initials
                    )}
                    <span className="sidebar__online-status"></span>
                </button>
            </div>
        </aside>
    );
}

export default Sidebar;