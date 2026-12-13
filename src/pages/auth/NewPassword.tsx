import { Link, Typography } from '@mui/material';
import { CaretLeft } from 'phosphor-react';
import { Link as RouterLink } from 'react-router-dom';
import NewPasswordForm from '../../sections/auth/NewPasswordForm';
import '../../styles/login.scss';

const NewPassword = () => {
    return (
        <div className="auth-page">
            <Typography variant="h3" className="auth-page-title">Nhập mật khẩu mới</Typography>
            <Typography className="auth-description">Nhập lại mật khẩu </Typography>
            <NewPasswordForm />
            <Link component={RouterLink} to="/auth/login" color="inherit" variant="subtitle2" className="auth-back-link">
                <CaretLeft /> Trở lại đăng nhập
            </Link>
        </div>
    );
};

export default NewPassword;
