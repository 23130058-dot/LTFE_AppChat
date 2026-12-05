import { Navigate, Route, Routes } from "react-router-dom";
import type { ReactNode } from "react";
import DashboardLayout from "./components/layouts/DasboardLayout/DashboardLayout";
import GeneralApp from "./pages/GeneralApp";
import FriendsPage from "./pages/Friends/FriendsPage";
import SettingsPage from "./pages/Settings/SettingsPage";
import Login from "./pages/auth/Login";
import Register from "./pages/auth/Register";
import ResetPassword from "./pages/auth/ResetPassword";
import NewPassword from "./pages/auth/NewPassword";
import GroupDetailsPage from "./pages/Groups/GroupDetailsPage";
import { useEffect } from "react";
import {
    connect,
    onOpen,
    requestAuth,
} from "./services/appChatSocket";
import {
    getCurrentUser,
    getLoginCode,
} from "./services/profileStorage";

function AuthLayout({ children }: { children: ReactNode }) {
    useEffect(() => {
        const relogin = () => {
            const user = getCurrentUser();
            const code = getLoginCode();

            if (!user || !code) return;

            void requestAuth("RE_LOGIN", { user, code }).catch((error) => {
                console.error("Đăng nhập lại thất bại:", error);
            });
        };

        const unsubscribe = onOpen(relogin);

        if (getCurrentUser() && getLoginCode()) {
            connect();
        }

        return unsubscribe;
    }, []);
    return (
        <div className="auth-layout">
            {children}
        </div>
    );
}

function App() {
    return (
        <Routes>
            <Route path="/" element={<Navigate to="/auth/login" replace />}/>
            <Route path="/login" element={<AuthLayout><Login /></AuthLayout>}/>
            <Route path="/auth/login" element={<AuthLayout><Login /></AuthLayout>}/>
            <Route path="/auth/register" element={<AuthLayout><Register /></AuthLayout>}/>
            <Route path="/auth/reset-password" element={<AuthLayout><ResetPassword /></AuthLayout>}/>
            <Route path="/auth/new-password" element={<AuthLayout><NewPassword /></AuthLayout>}/>
            <Route path="/reset-password" element={<AuthLayout><NewPassword /></AuthLayout>}/>

            {/* Các trang chính */}
            <Route element={<DashboardLayout />}>
                <Route path="/app" element={<GeneralApp />} />
                <Route path="/groups/:groupId" element={<GroupDetailsPage />}/>
                <Route path="/friends" element={<FriendsPage />} />
                <Route path="/settings" element={<SettingsPage />} />
            </Route>

            <Route
                path="*"
                element={<Navigate to="/auth/login" replace />}
            />
        </Routes>
    );
}

export default App;
