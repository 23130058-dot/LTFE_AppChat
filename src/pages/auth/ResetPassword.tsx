import { Link, Typography } from '@mui/material';
import { CaretLeft } from 'phosphor-react';
import { Link as RouterLink } from 'react-router-dom';
import ResetPasswordForm from '../../sections/auth/ResetPasswordForm';
import '../../styles/login.scss';

const ResetPassword = () => {
    return (
        <div className="auth-page">
            <Typography variant="h3" className="auth-page-title">Quên mật khẩu?</Typography>
            <Typography className="auth-description">
                Hãy nhập địa chỉ email liên kết với tài khoản của bạn để yêu cầu đặt lại mật khẩu.
            </Typography>
            <ResetPasswordForm />
            <Link component={RouterLink} to="/auth/login" color="inherit" variant="subtitle2" className="auth-back-link">
                <CaretLeft /> Quay lại đăng nhập
            </Link>
        </div>
    );
};

export default ResetPassword;
