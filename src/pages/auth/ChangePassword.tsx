import { Link } from "@mui/material";
import { CaretLeft } from "phosphor-react";
import { Link as RouterLink, Navigate } from "react-router-dom";
import ChangePasswordForm from "../../sections/auth/ChangePasswordForm";
import { getCurrentUser } from "../../services/profileStorage";
import "../../styles/login.scss";

export default function ChangePassword() {
    if (!getCurrentUser()) {
        return <Navigate to="/auth/login" replace />;
    }

    return (
        <div className="auth-page change-password-page">
            <h1 className="auth-page-title">Đổi mật khẩu</h1>
            <p className="auth-description">
                Nhập mật khẩu hiện tại và tạo mật khẩu mới cho tài khoản của bạn.
            </p>

            <ChangePasswordForm />

            <Link
                component={RouterLink}
                to="/settings"
                color="inherit"
                underline="hover"
                className="auth-back-link"
            >
                <CaretLeft size={18} /> Quay lại cài đặt
            </Link>
        </div>
    );
}
